import os
from typing import Any, Callable, Optional

import psycopg
from authlib.integrations.starlette_client import OAuth
from fastapi import Depends, HTTPException, Request, Response, status
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from passlib.context import CryptContext

from database import get_db

SESSION_SECRET = (
    os.getenv("SECRET_KEY")
    or os.getenv("SESSION_SECRET")
    or "veleja-dev-session-secret-trocar-em-producao"
)
SESSION_COOKIE_NAME = os.getenv("SESSION_COOKIE_NAME", "veleja_session")
SESSION_MAX_AGE_SECONDS = int(os.getenv("SESSION_MAX_AGE_SECONDS", "604800"))
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "").strip()
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
GOOGLE_REDIRECT_URI = os.getenv(
    "GOOGLE_REDIRECT_URI",
    "http://localhost:8000/api/v1/auth/google/callback",
).strip()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
serializer = URLSafeTimedSerializer(SESSION_SECRET, salt="veleja-auth-session")

oauth = OAuth()
if GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET:
    oauth.register(
        name="google",
        client_id=GOOGLE_CLIENT_ID,
        client_secret=GOOGLE_CLIENT_SECRET,
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )


def hash_password(password: str) -> str:
    """Gera hash bcrypt para armazenamento seguro."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: Optional[str]) -> bool:
    """Verifica senha em texto plano contra hash armazenado."""
    if not hashed_password:
        return False
    try:
        return pwd_context.verify(plain_password, hashed_password)
    except Exception:
        return False


def create_session_token(user_id: int, perfil: str) -> str:
    """Assina payload mínimo de sessão."""
    return serializer.dumps({"uid": user_id, "perfil": perfil})


def decode_session_token(token: str) -> Optional[dict[str, Any]]:
    """Valida assinatura e expiração do cookie de sessão."""
    try:
        data = serializer.loads(token, max_age=SESSION_MAX_AGE_SECONDS)
        if isinstance(data, dict) and isinstance(data.get("uid"), int):
            return data
        return None
    except (BadSignature, SignatureExpired):
        return None


def set_session_cookie(response: Response, user_id: int, perfil: str) -> None:
    """Grava cookie HttpOnly SameSite=lax no navegador."""
    token = create_session_token(user_id, perfil)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        max_age=SESSION_MAX_AGE_SECONDS,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    """Remove cookie de sessão."""
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
        path="/",
    )


def get_current_user_optional(
    request: Request,
    conn: psycopg.Connection = Depends(get_db),
) -> Optional[dict[str, Any]]:
    """Retorna usuário autenticado pelo cookie ou None se anônimo."""
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        return None

    payload = decode_session_token(token)
    if not payload:
        return None

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, nome, email, google_id, perfil, ativo, criado_em
            FROM usuarios
            WHERE id = %s AND ativo = TRUE
            """,
            (payload["uid"],),
        )
        user = cur.fetchone()

    return user


def get_current_user(
    user: Optional[dict[str, Any]] = Depends(get_current_user_optional),
) -> dict[str, Any]:
    """Exige usuário autenticado na requisição."""
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticação necessária.",
        )
    return user


def require_roles(*roles: str) -> Callable[..., dict[str, Any]]:
    """Cria dependência que exige um dos perfis permitidos."""

    def _dependency(
        user: dict[str, Any] = Depends(get_current_user),
    ) -> dict[str, Any]:
        if user["perfil"] not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Você não tem permissão para acessar este recurso.",
            )
        return user

    return _dependency
