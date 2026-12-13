import logging
import os
import re
from contextlib import asynccontextmanager
from datetime import date, datetime, time
from pathlib import Path
from typing import Any, Literal, Optional
from uuid import uuid4

import psycopg # type: ignore
from authlib.integrations.starlette_client import OAuthError # type: ignore
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, UploadFile, status # type: ignore
from fastapi.middleware.cors import CORSMiddleware # type: ignore
from fastapi.responses import RedirectResponse # type: ignore
from fastapi.staticfiles import StaticFiles # type: ignore
from pydantic import BaseModel, Field, field_validator # type: ignore
from starlette.middleware.sessions import SessionMiddleware # type: ignore

from auth import (
    COOKIE_SECURE,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI,
    SESSION_SECRET,
    clear_session_cookie,
    get_current_user,
    get_current_user_optional,
    hash_password,
    oauth,
    require_roles,
    set_session_cookie,
    verify_password,
)
from database import ensure_schema_migrations, get_db

logger = logging.getLogger("veleja.api")
BASE_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BASE_DIR / "uploads"
VESSEL_UPLOADS_DIR = UPLOADS_DIR / "embarcacoes"
VESSEL_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").strip().rstrip("/")
EXTRA_CORS_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
ALLOWED_ORIGINS = list(
    dict.fromkeys(
        origin
        for origin in [
            FRONTEND_URL,
            *EXTRA_CORS_ORIGINS,
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
        if origin
    )
)
EMAIL_REGEX = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ApprovalStatus = Literal["pendente", "aprovada", "reprovada"]

@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        ensure_schema_migrations()
    except Exception:
        pass
    yield


app = FastAPI(
    title="Plataforma Fluvial Veleja API",
    version="1.0.0",
    description="API REST para consulta de viagens fluviais, embarcações, operador e moderação.",
    lifespan=lifespan,
)

app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET,
    same_site="lax",
    https_only=COOKIE_SECURE,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


# ============================================================================
# Schemas Pydantic
# ============================================================================
class CadastroRequest(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    senha: str = Field(min_length=6, max_length=128)
    perfil: Literal["passageiro", "embarcacao"] = "passageiro"


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    senha: str = Field(min_length=1, max_length=128)


class OperadorViagemRequest(BaseModel):
    embarcacao_id: int
    rota_id: int
    data_partida: date
    hora_partida: str = Field(pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    hora_chegada_estimada: str = Field(pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    preco_informativo: float = Field(ge=0)
    vagas_totais: int = Field(gt=0)
    vagas_disponiveis: Optional[int] = Field(default=None, ge=0)

    @field_validator("hora_partida", "hora_chegada_estimada")
    @classmethod
    def validar_hora_valida(cls, value: str) -> str:
        fmt = "%H:%M:%S" if len(value) == 8 else "%H:%M"
        try:
            datetime.strptime(value, fmt)
        except ValueError as exc:
            raise ValueError("Horário inválido. Utilize HH:MM ou HH:MM:SS válido.") from exc
        return value


class MunicipioRequest(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    uf: str = Field(min_length=2, max_length=2)
    regiao: str = Field(default="", max_length=80)
    descricao: str = Field(default="", max_length=2000)
    imagem_url: Optional[str] = Field(default=None, max_length=500)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    ativo: bool = True


class PortoRequest(BaseModel):
    municipio_id: int = Field(gt=0)
    nome: str = Field(min_length=2, max_length=160)
    endereco: str = Field(min_length=2, max_length=255)
    ponto_embarque: str = Field(default="", max_length=255)
    observacoes: str = Field(default="", max_length=2000)
    mapa_url: Optional[str] = Field(default=None, max_length=500)
    ativo: bool = True


class PortoEmbarcacaoRequest(BaseModel):
    embarcacao_id: int = Field(gt=0)


class RotaRequest(BaseModel):
    porto_origem_id: int = Field(gt=0)
    porto_destino_id: int = Field(gt=0)
    duracao_min: int = Field(gt=0)
    ativa: bool = True


class ModeracaoRequest(BaseModel):
    status: Literal["pendente", "aprovada", "reprovada"]
    motivo: str = Field(default="", max_length=1000)


class MunicipioRequest(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    uf: str = Field(default="PA", min_length=2, max_length=2)
    regiao_integracao: str = Field(default="", max_length=100)
    regiao: str = Field(default="", max_length=100)
    descricao: str = Field(default="", max_length=2000)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    imagem_url: Optional[str] = Field(default=None, max_length=500)
    ativo: bool = True


class PortoRequest(BaseModel):
    municipio_id: int = Field(gt=0)
    nome: str = Field(min_length=2, max_length=160)
    endereco: str = Field(min_length=2, max_length=255)
    ponto_embarque: str = Field(default="", max_length=200)
    observacoes_estrutura: str = Field(default="", max_length=2000)
    mapa_url: Optional[str] = Field(default=None, max_length=500)
    tem_cobertura: bool = False
    tem_acessibilidade: bool = False
    tem_bilheteria: bool = False
    ativo: bool = True


class PortoEmbarcacaoRequest(BaseModel):
    embarcacao_id: int = Field(gt=0)


class RotaRequest(BaseModel):
    porto_origem_id: int = Field(gt=0)
    porto_destino_id: int = Field(gt=0)
    duracao_min: int = Field(gt=0)
    ativa: bool = True


class ModeracaoRequest(BaseModel):
    motivo: str = Field(default="", max_length=500)


# ============================================================================
# Utilitarios de formatacao e upload seguro
# ============================================================================
def _clean_text(value: Any, fallback: Optional[str] = "") -> str:
    if value is None:
        return (fallback or "").strip()
    cleaned = str(value).strip()
    return cleaned if cleaned else (fallback or "").strip()
def _fmt_time(value: Any) -> str:
    if isinstance(value, time):
        return value.strftime("%H:%M")
    if isinstance(value, str):
        return value[:5]
    return ""


def _fmt_date(value: Any) -> str:
    if isinstance(value, date):
        return value.isoformat()
    return str(value) if value is not None else ""


def _parse_bool(value: Any, default: bool = False) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    return str(value).strip().lower() in {"1", "true", "sim", "yes", "on"}


def _serialize_user(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "nome": row["nome"],
        "email": row["email"],
        "perfil": row["perfil"],
        "ativo": row["ativo"],
    }


def _serialize_trip_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "embarcacao_id": row["embarcacao_id"],
        "embarcacao_nome": row["embarcacao_nome"],
        "embarcacao_tipo": row["embarcacao_tipo"],
        "foto_url": row["foto_url"],
        "origem_municipio": row["origem_municipio"],
        "origem_uf": row["origem_uf"],
        "origem_porto": row["origem_porto"],
        "origem_mapa_url": row["origem_mapa_url"],
        "destino_municipio": row["destino_municipio"],
        "destino_uf": row["destino_uf"],
        "destino_porto": row["destino_porto"],
        "destino_mapa_url": row["destino_mapa_url"],
        "data_partida": _fmt_date(row["data_partida"]),
        "hora_partida": _fmt_time(row["hora_partida"]),
        "hora_chegada_estimada": _fmt_time(row["hora_chegada_estimada"]),
        "duracao_min": row["duracao_min"],
        "preco_informativo": float(row["preco_informativo"]),
        "vagas_totais": row["vagas_totais"],
        "vagas_disponiveis": row["vagas_disponiveis"],
        "status": row["status"],
        "nota_media": float(row["nota_media"] or 0),
        "total_avaliacoes": int(row["total_avaliacoes"] or 0),
        "salva": bool(row.get("salva", False)),
    }


def _is_valid_image_magic(data: bytes, ext: str) -> bool:
    if ext in {".jpg", ".jpeg"}:
        return data.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == ".webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


async def _save_vessel_photo(upload: UploadFile) -> str:
    filename = upload.filename or ""
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Formato de imagem inválido. Utilize .jpg, .jpeg, .png ou .webp.",
        )

    content = await upload.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Arquivo de imagem vazio.",
        )
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A imagem excede o limite máximo de 5 MB.",
        )
    if not _is_valid_image_magic(content, ext):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Conteúdo do arquivo não corresponde a uma imagem válida.",
        )

    safe_name = f"{uuid4().hex}{ext}"
    dest_path = (VESSEL_UPLOADS_DIR / safe_name).resolve()
    if dest_path.parent != VESSEL_UPLOADS_DIR.resolve():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Caminho de upload inválido.",
        )

    dest_path.write_bytes(content)
    return f"/uploads/embarcacoes/{safe_name}"


async def _extract_vessel_payload(request: Request) -> tuple[dict[str, Any], Optional[UploadFile]]:
    content_type = request.headers.get("content-type", "").lower()
    if "application/json" in content_type:
        body = await request.json()
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="Payload JSON inválido.")
        return body, None

    form = await request.form()
    data: dict[str, Any] = {}
    upload_file: Optional[UploadFile] = None
    for key, value in form.multi_items():
        if isinstance(value, UploadFile) or hasattr(value, "filename"):
            if key == "foto" and getattr(value, "filename", None):
                upload_file = value  # type: ignore[assignment]
        else:
            data[key] = value
    return data, upload_file


def _sync_vessel_amenities(
    conn: psycopg.Connection,
    embarcacao_id: int,
    flags: dict[str, bool],
) -> None:
    amenity_defaults = {
        "camarote": ("Assentos reclináveis", flags.get("tem_camarote", False)),
        "banheiro": ("Banheiro a bordo", flags.get("tem_banheiro", True)),
        "lanchonete": ("Lanche e café a bordo", flags.get("aceita_cartao_lanchonete", False)),
        "wifi": ("Disponível", flags.get("tem_wifi", False)),
        "coletes": ("Para todos os passageiros", flags.get("tem_coletes", True)),
        "janta": ("Jantar servido a bordo", flags.get("serve_janta", False)),
    }

    with conn.cursor() as cur:
        cur.execute("SELECT id, chave FROM comodidades")
        catalog = {row["chave"]: row["id"] for row in cur.fetchall()}

        for chave, (default_detail, is_available) in amenity_defaults.items():
            comodidade_id = catalog.get(chave)
            if not comodidade_id:
                continue
            cur.execute(
                """
                INSERT INTO embarcacao_comodidades (embarcacao_id, comodidade_id, detalhe, disponivel)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (embarcacao_id, comodidade_id)
                DO UPDATE SET disponivel = EXCLUDED.disponivel
                """,
                (embarcacao_id, comodidade_id, default_detail, is_available),
            )


# ============================================================================
# Endpoints Publicos (Viagens, Embarcacoes, Rotas, Health)
# ============================================================================
@app.get("/api/v1/health")
def health_check(conn: psycopg.Connection = Depends(get_db)) -> dict[str, str]:
    with conn.cursor() as cur:
        cur.execute("SELECT 1 AS ok")
        cur.fetchone()
    return {"status": "ok"}


@app.get("/api/v1/embarcacoes")
def listar_embarcacoes_publicas(
    destino: Optional[str] = Query(default=None, max_length=100),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    conditions = ["LOWER(TRIM(e.status_aprovacao)) = 'aprovada'"]
    params: list[Any] = []
    if destino and destino.strip():
        termo = f"%{destino.strip()}%"
        conditions.append(
            "(e.nome ILIKE %s OR e.tipo ILIKE %s OR e.descricao ILIKE %s)"
        )
        params.extend([termo, termo, termo])
    where_sql = " AND ".join(conditions)
    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT
                e.id, e.nome, e.tipo, e.capacidade, e.nome_piloto, e.foto_url, e.descricao,
                e.tem_wifi, e.aceita_cartao_passagem, e.aceita_cartao_lanchonete,
                e.serve_janta, e.tem_coletes, e.tem_banheiro, e.tem_camarote,
                e.destaque,
                COALESCE(av.nota_media, 0)::numeric(3,1) AS nota_media,
                COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes,
                COALESCE(vt.total_viagens, 0) AS total_viagens,
                COALESCE(vt.menor_preco, 0)::numeric(10,2) AS menor_preco
            FROM embarcacoes e
            LEFT JOIN (
                SELECT embarcacao_id, ROUND(AVG(nota)::numeric, 1) AS nota_media, COUNT(*)::int AS total_avaliacoes
                FROM avaliacoes
                GROUP BY embarcacao_id
            ) av ON av.embarcacao_id = e.id
            LEFT JOIN (
                SELECT v.embarcacao_id, COUNT(*)::int AS total_viagens, MIN(v.preco_informativo) AS menor_preco
                FROM viagens v
                JOIN rotas r ON r.id = v.rota_id
                WHERE r.ativa = TRUE
                GROUP BY v.embarcacao_id
            ) vt ON vt.embarcacao_id = e.id
            WHERE {where_sql}
            ORDER BY e.destaque DESC, e.criado_em DESC, e.id DESC
            """,
            tuple(params),
        )
        rows = cur.fetchall()
    return [
        {
            **row,
            "nota_media": float(row["nota_media"] or 0),
            "total_avaliacoes": int(row["total_avaliacoes"] or 0),
            "total_viagens": int(row["total_viagens"] or 0),
            "menor_preco": float(row["menor_preco"] or 0),
        }
        for row in rows
    ]


@app.get("/api/v1/rotas")
def listar_rotas(conn: psycopg.Connection = Depends(get_db)) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                r.id,
                r.duracao_min,
                po.nome AS porto_origem,
                mo.nome AS municipio_origem,
                pd.nome AS porto_destino,
                md.nome AS municipio_destino
            FROM rotas r
            JOIN portos po ON po.id = r.porto_origem_id
            JOIN municipios mo ON mo.id = po.municipio_id
            JOIN portos pd ON pd.id = r.porto_destino_id
            JOIN municipios md ON md.id = pd.municipio_id
            WHERE r.ativa = TRUE
            ORDER BY mo.nome, md.nome
            """
        )
        return cur.fetchall()


@app.get("/api/v1/viagens")
def listar_viagens(
    destino: Optional[str] = Query(default=None, max_length=100),
    origem: Optional[str] = Query(default=None, max_length=100),
    user: Optional[dict[str, Any]] = Depends(get_current_user_optional),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    user_id = user["id"] if user else None

    conditions = [
        "LOWER(TRIM(e.status_aprovacao)) = 'aprovada'",
        "r.ativa = TRUE",
        "v.ativa = TRUE",
        "v.data_partida >= CURRENT_DATE",
    ]
    params: list[Any] = [user_id]

    if destino and destino.strip():
        termo = f"%{destino.strip()}%"
        conditions.append("(md.nome ILIKE %s OR pd.nome ILIKE %s)")
        params.extend([termo, termo])

    if origem and origem.strip():
        termo_origem = f"%{origem.strip()}%"
        conditions.append("(mo.nome ILIKE %s OR po.nome ILIKE %s)")
        params.extend([termo_origem, termo_origem])

    where_sql = " AND ".join(conditions)

    query = f"""
        SELECT
            v.id,
            v.embarcacao_id,
            e.nome AS embarcacao_nome,
            e.tipo AS embarcacao_tipo,
            e.foto_url,
            mo.nome AS origem_municipio,
            mo.uf AS origem_uf,
            po.nome AS origem_porto,
            po.mapa_url AS origem_mapa_url,
            md.nome AS destino_municipio,
            md.uf AS destino_uf,
            pd.nome AS destino_porto,
            pd.mapa_url AS destino_mapa_url,
            v.data_partida,
            v.hora_partida,
            v.hora_chegada_estimada,
            r.duracao_min,
            v.preco_informativo,
            v.vagas_totais,
            v.vagas_disponiveis,
            v.status,
            COALESCE(av.nota_media, 0)::numeric(3,1) AS nota_media,
            COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes,
            CASE WHEN vs.id IS NOT NULL THEN TRUE ELSE FALSE END AS salva
        FROM viagens v
        JOIN embarcacoes e ON e.id = v.embarcacao_id
        JOIN rotas r ON r.id = v.rota_id
        JOIN portos po ON po.id = r.porto_origem_id
        JOIN municipios mo ON mo.id = po.municipio_id
        JOIN portos pd ON pd.id = r.porto_destino_id
        JOIN municipios md ON md.id = pd.municipio_id
        LEFT JOIN (
            SELECT
                embarcacao_id,
                ROUND(AVG(nota)::numeric, 1) AS nota_media,
                COUNT(*)::int AS total_avaliacoes
            FROM avaliacoes
            GROUP BY embarcacao_id
        ) av ON av.embarcacao_id = e.id
        LEFT JOIN viagens_salvas vs
            ON vs.viagem_id = v.id AND vs.usuario_id = %s
        WHERE {where_sql}
        ORDER BY v.data_partida ASC, v.hora_partida ASC, v.id ASC
    """

    with conn.cursor() as cur:
        cur.execute(query, tuple(params))
        rows = cur.fetchall()

    return [_serialize_trip_row(r) for r in rows]


@app.get("/api/v1/embarcacoes/{embarcacao_id}")
def obter_embarcacao(
    embarcacao_id: int,
    user: Optional[dict[str, Any]] = Depends(get_current_user_optional),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                e.*,
                COALESCE(av.nota_media, 0)::numeric(3,1) AS nota_media,
                COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes
            FROM embarcacoes e
            LEFT JOIN (
                SELECT
                    embarcacao_id,
                    ROUND(AVG(nota)::numeric, 1) AS nota_media,
                    COUNT(*)::int AS total_avaliacoes
                FROM avaliacoes
                GROUP BY embarcacao_id
            ) av ON av.embarcacao_id = e.id
            WHERE e.id = %s
            """,
            (embarcacao_id,),
        )
        vessel = cur.fetchone()

    if not vessel:
        raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

    is_owner_or_admin = bool(
        user and (user["perfil"] == "admin" or user["id"] == vessel["usuario_id"])
    )
    if str(vessel["status_aprovacao"]).strip().lower() != "aprovada" and not is_owner_or_admin:
        raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

    user_id = user["id"] if user else None
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                c.id,
                c.chave,
                c.titulo,
                c.categoria,
                c.icone,
                ec.detalhe,
                ec.disponivel
            FROM embarcacao_comodidades ec
            JOIN comodidades c ON c.id = ec.comodidade_id
            WHERE ec.embarcacao_id = %s AND ec.disponivel = TRUE
            ORDER BY c.id ASC
            """,
            (embarcacao_id,),
        )
        comodidades = cur.fetchall()

        cur.execute(
            """
            SELECT
                a.id,
                a.nota,
                a.comentario,
                a.criado_em,
                u.nome AS autor_nome
            FROM avaliacoes a
            JOIN usuarios u ON u.id = a.usuario_id
            WHERE a.embarcacao_id = %s
            ORDER BY a.criado_em DESC, a.id DESC
            LIMIT 12
            """,
            (embarcacao_id,),
        )
        avaliacoes_raw = cur.fetchall()

        cur.execute(
            """
            SELECT
                v.id,
                v.embarcacao_id,
                e.nome AS embarcacao_nome,
                e.tipo AS embarcacao_tipo,
                e.foto_url,
                mo.nome AS origem_municipio,
                mo.uf AS origem_uf,
                po.nome AS origem_porto,
                po.mapa_url AS origem_mapa_url,
                md.nome AS destino_municipio,
                md.uf AS destino_uf,
                pd.nome AS destino_porto,
                pd.mapa_url AS destino_mapa_url,
                v.data_partida,
                v.hora_partida,
                v.hora_chegada_estimada,
                r.duracao_min,
                v.preco_informativo,
                v.vagas_totais,
                v.vagas_disponiveis,
                v.status,
                %s::numeric(3,1) AS nota_media,
                %s::int AS total_avaliacoes,
                CASE WHEN vs.id IS NOT NULL THEN TRUE ELSE FALSE END AS salva
            FROM viagens v
            JOIN embarcacoes e ON e.id = v.embarcacao_id
            JOIN rotas r ON r.id = v.rota_id
            JOIN portos po ON po.id = r.porto_origem_id
            JOIN municipios mo ON mo.id = po.municipio_id
            JOIN portos pd ON pd.id = r.porto_destino_id
            JOIN municipios md ON md.id = pd.municipio_id
            LEFT JOIN viagens_salvas vs
                ON vs.viagem_id = v.id AND vs.usuario_id = %s
            WHERE v.embarcacao_id = %s AND r.ativa = TRUE
            ORDER BY v.data_partida ASC, v.hora_partida ASC
            """,
            (
                vessel["nota_media"],
                vessel["total_avaliacoes"],
                user_id,
                embarcacao_id,
            ),
        )
        viagens_raw = cur.fetchall()

    avaliacoes = [
        {
            "id": a["id"],
            "nota": int(a["nota"]),
            "comentario": a["comentario"],
            "autor_nome": a["autor_nome"],
            "criado_em": a["criado_em"].isoformat() if a["criado_em"] else "",
        }
        for a in avaliacoes_raw
    ]

    viagens = [_serialize_trip_row(v) for v in viagens_raw]
    menor_preco = min((v["preco_informativo"] for v in viagens), default=0.0)

    return {
        "id": vessel["id"],
        "nome": vessel["nome"],
        "tipo": vessel["tipo"],
        "capacidade": vessel["capacidade"],
        "nome_piloto": vessel["nome_piloto"],
        "foto_url": vessel["foto_url"],
        "descricao": vessel["descricao"],
        "tem_wifi": vessel["tem_wifi"],
        "aceita_cartao_passagem": vessel["aceita_cartao_passagem"],
        "aceita_cartao_lanchonete": vessel["aceita_cartao_lanchonete"],
        "serve_janta": vessel["serve_janta"],
        "tem_coletes": vessel["tem_coletes"],
        "tem_banheiro": vessel["tem_banheiro"],
        "tem_camarote": vessel["tem_camarote"],
        "status_aprovacao": vessel["status_aprovacao"],
        "motivo_moderacao": vessel.get("motivo_moderacao", "") if is_owner_or_admin else "",
        "destaque": bool(vessel.get("destaque", False)),
        "nota_media": float(vessel["nota_media"] or 0),
        "total_avaliacoes": int(vessel["total_avaliacoes"] or 0),
        "menor_preco": menor_preco,
        "comodidades": comodidades,
        "avaliacoes": avaliacoes,
        "viagens": viagens,
    }


# ============================================================================
# Autenticacao (Email/Senha + Google OAuth 2.0 + Sessao HttpOnly)
# ============================================================================
@app.post("/api/v1/auth/cadastro", status_code=status.HTTP_201_CREATED)
def cadastrar_usuario(
    payload: CadastroRequest,
    response: Response,
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    email_norm = payload.email.strip().lower()
    nome_norm = payload.nome.strip()
    if len(nome_norm) < 2:
        raise HTTPException(status_code=400, detail="Informe um nome válido.")
    if not EMAIL_REGEX.match(email_norm):
        raise HTTPException(status_code=400, detail="Informe um e-mail válido.")

    with conn.cursor() as cur:
        cur.execute("SELECT id FROM usuarios WHERE email = %s", (email_norm,))
        if cur.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Já existe uma conta cadastrada com este e-mail.",
            )

        senha_hash = hash_password(payload.senha)
        cur.execute(
            """
            INSERT INTO usuarios (nome, email, senha_hash, perfil, ativo)
            VALUES (%s, %s, %s, %s, TRUE)
            RETURNING id, nome, email, perfil, ativo
            """,
            (nome_norm, email_norm, senha_hash, payload.perfil),
        )
        new_user = cur.fetchone()

    set_session_cookie(response, new_user["id"], new_user["perfil"])
    return {"usuario": _serialize_user(new_user)}


@app.post("/api/v1/auth/login")
def login_usuario(
    payload: LoginRequest,
    response: Response,
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    email_norm = payload.email.strip().lower()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, nome, email, senha_hash, perfil, ativo
            FROM usuarios
            WHERE email = %s
            """,
            (email_norm,),
        )
        user = cur.fetchone()

    if not user or not user["ativo"] or not verify_password(payload.senha, user["senha_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha inválidos.",
        )

    set_session_cookie(response, user["id"], user["perfil"])
    return {"usuario": _serialize_user(user)}


@app.post("/api/v1/auth/logout")
def logout_usuario(response: Response) -> dict[str, str]:
    clear_session_cookie(response)
    return {"mensagem": "Sessão encerrada com sucesso."}


@app.get("/api/v1/auth/me")
def obter_usuario_atual(
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    return {"usuario": _serialize_user(user)}


@app.get("/api/v1/auth/google")
async def google_login(request: Request) -> Response:
    if not (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET):
        return RedirectResponse(
            url=f"{FRONTEND_URL}/login?erro=google_nao_configurado",
            status_code=status.HTTP_302_FOUND,
        )
    google_client = oauth.create_client("google")
    return await google_client.authorize_redirect(request, GOOGLE_REDIRECT_URI)


@app.get("/api/v1/auth/google/callback")
async def google_callback(
    request: Request,
    conn: psycopg.Connection = Depends(get_db),
) -> Response:
    if not (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET):
        return RedirectResponse(
            url=f"{FRONTEND_URL}/login?erro=google_nao_configurado",
            status_code=status.HTTP_302_FOUND,
        )

    google_client = oauth.create_client("google")
    try:
        token = await google_client.authorize_access_token(request)
        userinfo = token.get("userinfo")
        if not userinfo:
            userinfo = await google_client.userinfo(token=token)
    except OAuthError:
        return RedirectResponse(
            url=f"{FRONTEND_URL}/login?erro=google_autenticacao",
            status_code=status.HTTP_302_FOUND,
        )

    google_id = str(userinfo.get("sub", "")).strip()
    email = str(userinfo.get("email", "")).strip().lower()
    nome = str(userinfo.get("name", "Passageiro Veleja")).strip() or "Passageiro Veleja"

    if not google_id or not email:
        return RedirectResponse(
            url=f"{FRONTEND_URL}/login?erro=google_dados_invalidos",
            status_code=status.HTTP_302_FOUND,
        )

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, nome, email, google_id, perfil, ativo
            FROM usuarios
            WHERE google_id = %s OR email = %s
            LIMIT 1
            """,
            (google_id, email),
        )
        user = cur.fetchone()

        if user:
            if not user["ativo"]:
                return RedirectResponse(
                    url=f"{FRONTEND_URL}/login?erro=usuario_inativo",
                    status_code=status.HTTP_302_FOUND,
                )
            if not user["google_id"]:
                cur.execute(
                    "UPDATE usuarios SET google_id = %s WHERE id = %s",
                    (google_id, user["id"]),
                )
        else:
            cur.execute(
                """
                INSERT INTO usuarios (nome, email, google_id, perfil, ativo)
                VALUES (%s, %s, %s, 'passageiro', TRUE)
                RETURNING id, nome, email, google_id, perfil, ativo
                """,
                (nome, email, google_id),
            )
            user = cur.fetchone()

    redirect = RedirectResponse(url=f"{FRONTEND_URL}/viagens", status_code=status.HTTP_302_FOUND)
    set_session_cookie(redirect, user["id"], user["perfil"])
    return redirect


# ============================================================================
# Viagens Salvas do Passageiro (Lista Informativa - Sem Compra/Desconto)
# ============================================================================
@app.get("/api/v1/minhas-viagens")
def listar_minhas_viagens(
    user: dict[str, Any] = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                v.id,
                v.embarcacao_id,
                e.nome AS embarcacao_nome,
                e.tipo AS embarcacao_tipo,
                e.foto_url,
                mo.nome AS origem_municipio,
                mo.uf AS origem_uf,
                po.nome AS origem_porto,
                po.mapa_url AS origem_mapa_url,
                md.nome AS destino_municipio,
                md.uf AS destino_uf,
                pd.nome AS destino_porto,
                pd.mapa_url AS destino_mapa_url,
                v.data_partida,
                v.hora_partida,
                v.hora_chegada_estimada,
                r.duracao_min,
                v.preco_informativo,
                v.vagas_totais,
                v.vagas_disponiveis,
                v.status,
                COALESCE(av.nota_media, 0)::numeric(3,1) AS nota_media,
                COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes,
                TRUE AS salva
            FROM viagens_salvas vs
            JOIN viagens v ON v.id = vs.viagem_id
            JOIN embarcacoes e ON e.id = v.embarcacao_id
            JOIN rotas r ON r.id = v.rota_id
            JOIN portos po ON po.id = r.porto_origem_id
            JOIN municipios mo ON mo.id = po.municipio_id
            JOIN portos pd ON pd.id = r.porto_destino_id
            JOIN municipios md ON md.id = pd.municipio_id
            LEFT JOIN (
                SELECT
                    embarcacao_id,
                    ROUND(AVG(nota)::numeric, 1) AS nota_media,
                    COUNT(*)::int AS total_avaliacoes
                FROM avaliacoes
                GROUP BY embarcacao_id
            ) av ON av.embarcacao_id = e.id
            WHERE vs.usuario_id = %s
            ORDER BY vs.criado_em DESC
            """,
            (user["id"],),
        )
        rows = cur.fetchall()

    return [_serialize_trip_row(r) for r in rows]


@app.post("/api/v1/minhas-viagens/{viagem_id}", status_code=status.HTTP_201_CREATED)
def salvar_viagem(
    viagem_id: int,
    user: dict[str, Any] = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT v.id
            FROM viagens v
            JOIN embarcacoes e ON e.id = v.embarcacao_id
            WHERE v.id = %s AND e.status_aprovacao = 'aprovada'
            """,
            (viagem_id,),
        )
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Viagem não encontrada.")

        cur.execute(
            """
            INSERT INTO viagens_salvas (usuario_id, viagem_id)
            VALUES (%s, %s)
            ON CONFLICT (usuario_id, viagem_id) DO NOTHING
            """,
            (user["id"], viagem_id),
        )

    return {"mensagem": "Viagem salva na sua lista informativa.", "viagem_id": viagem_id}


@app.delete("/api/v1/minhas-viagens/{viagem_id}")
def remover_viagem_salva(
    viagem_id: int,
    user: dict[str, Any] = Depends(get_current_user),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            """
            DELETE FROM viagens_salvas
            WHERE usuario_id = %s AND viagem_id = %s
            RETURNING id
            """,
            (user["id"], viagem_id),
        )
        removed = cur.fetchone()

    if not removed:
        raise HTTPException(status_code=404, detail="Viagem salva não encontrada.")

    return {"mensagem": "Viagem removida da sua lista.", "viagem_id": viagem_id}


# ============================================================================
# Portal do Operador de Embarcacao (Validacao Estrita de Posse)
# ============================================================================
@app.get("/api/v1/operador/embarcacoes")
def listar_embarcacoes_operador(
    user: dict[str, Any] = Depends(require_roles("embarcacao", "admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                e.*,
                COALESCE(av.nota_media, 0)::numeric(3,1) AS nota_media,
                COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes
            FROM embarcacoes e
            LEFT JOIN (
                SELECT
                    embarcacao_id,
                    ROUND(AVG(nota)::numeric, 1) AS nota_media,
                    COUNT(*)::int AS total_avaliacoes
                FROM avaliacoes
                GROUP BY embarcacao_id
            ) av ON av.embarcacao_id = e.id
            WHERE e.usuario_id = %s
            ORDER BY e.criado_em DESC, e.id DESC
            """,
            (user["id"],),
        )
        vessels = cur.fetchall()

        result: list[dict[str, Any]] = []
        for vessel in vessels:
            cur.execute(
                """
                SELECT
                    v.id,
                    v.rota_id,
                    v.data_partida,
                    v.hora_partida,
                    v.hora_chegada_estimada,
                    v.preco_informativo,
                    v.vagas_totais,
                    v.vagas_disponiveis,
                    v.status,
                    mo.nome AS origem_municipio,
                    md.nome AS destino_municipio
                FROM viagens v
                JOIN rotas r ON r.id = v.rota_id
                JOIN portos po ON po.id = r.porto_origem_id
                JOIN municipios mo ON mo.id = po.municipio_id
                JOIN portos pd ON pd.id = r.porto_destino_id
                JOIN municipios md ON md.id = pd.municipio_id
                WHERE v.embarcacao_id = %s
                ORDER BY v.data_partida ASC, v.hora_partida ASC
                """,
                (vessel["id"],),
            )
            trips = [
                {
                    "id": t["id"],
                    "rota_id": t["rota_id"],
                    "data_partida": _fmt_date(t["data_partida"]),
                    "hora_partida": _fmt_time(t["hora_partida"]),
                    "hora_chegada_estimada": _fmt_time(t["hora_chegada_estimada"]),
                    "preco_informativo": float(t["preco_informativo"]),
                    "vagas_totais": t["vagas_totais"],
                    "vagas_disponiveis": t["vagas_disponiveis"],
                    "status": t["status"],
                    "origem_municipio": t["origem_municipio"],
                    "destino_municipio": t["destino_municipio"],
                }
                for t in cur.fetchall()
            ]
            result.append(
                {
                    **vessel,
                    "nota_media": float(vessel["nota_media"] or 0),
                    "total_avaliacoes": int(vessel["total_avaliacoes"] or 0),
                    "criado_em": vessel["criado_em"].isoformat() if vessel["criado_em"] else "",
                    "viagens": trips,
                }
            )

    return result


@app.post("/api/v1/operador/embarcacoes", status_code=status.HTTP_201_CREATED)
async def criar_embarcacao_operador(
    request: Request,
    user: dict[str, Any] = Depends(require_roles("embarcacao", "admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    data, upload_file = await _extract_vessel_payload(request)

    nome = str(data.get("nome", "")).strip()
    tipo = str(data.get("tipo", "")).strip()
    nome_piloto = str(data.get("nome_piloto", "")).strip()
    descricao = str(data.get("descricao", "")).strip()

    try:
        capacidade = int(data.get("capacidade", 0))
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Capacidade inválida.")

    if not nome or not tipo or not nome_piloto or capacidade <= 0:
        raise HTTPException(
            status_code=400,
            detail="Nome, tipo, nome do piloto e capacidade positiva são obrigatórios.",
        )

    foto_url = "/uploads/embarcacoes/estrela-do-mar.svg"
    if upload_file is not None:
        foto_url = await _save_vessel_photo(upload_file)

    flags = {
        "tem_wifi": _parse_bool(data.get("tem_wifi"), False),
        "aceita_cartao_passagem": _parse_bool(data.get("aceita_cartao_passagem"), False),
        "aceita_cartao_lanchonete": _parse_bool(data.get("aceita_cartao_lanchonete"), False),
        "serve_janta": _parse_bool(data.get("serve_janta"), False),
        "tem_coletes": _parse_bool(data.get("tem_coletes"), True),
        "tem_banheiro": _parse_bool(data.get("tem_banheiro"), True),
        "tem_camarote": _parse_bool(data.get("tem_camarote"), False),
    }

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO embarcacoes (
                usuario_id, nome, tipo, capacidade, nome_piloto, foto_url, descricao,
                tem_wifi, aceita_cartao_passagem, aceita_cartao_lanchonete, serve_janta,
                tem_coletes, tem_banheiro, tem_camarote, status_aprovacao
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'pendente')
            RETURNING *
            """,
            (
                user["id"],
                nome,
                tipo,
                capacidade,
                nome_piloto,
                foto_url,
                descricao,
                flags["tem_wifi"],
                flags["aceita_cartao_passagem"],
                flags["aceita_cartao_lanchonete"],
                flags["serve_janta"],
                flags["tem_coletes"],
                flags["tem_banheiro"],
                flags["tem_camarote"],
            ),
        )
        created = cur.fetchone()

    _sync_vessel_amenities(conn, created["id"], flags)
    created["criado_em"] = created["criado_em"].isoformat() if created["criado_em"] else ""
    return {"embarcacao": created}


@app.put("/api/v1/operador/embarcacoes/{embarcacao_id}")
async def atualizar_embarcacao_operador(
    embarcacao_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("embarcacao", "admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM embarcacoes WHERE id = %s", (embarcacao_id,))
        vessel = cur.fetchone()

    if not vessel:
        raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

    if vessel["usuario_id"] != user["id"] and user["perfil"] != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você só pode editar embarcações sob sua titularidade.",
        )

    data, upload_file = await _extract_vessel_payload(request)

    foto_url = vessel["foto_url"]
    if upload_file is not None:
        foto_url = await _save_vessel_photo(upload_file)

    nome = _clean_text(data.get("nome"), vessel["nome"])
    tipo = _clean_text(data.get("tipo"), vessel["tipo"])
    nome_piloto = _clean_text(data.get("nome_piloto"), vessel["nome_piloto"])
    if "descricao" in data:
        descricao = "" if data.get("descricao") is None else str(data.get("descricao")).strip()
    else:
        descricao = (vessel["descricao"] or "").strip()

    capacidade = vessel["capacidade"]
    if "capacidade" in data and str(data["capacidade"]).strip():
        try:
            capacidade = int(data["capacidade"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Capacidade inválida.")
        if capacidade <= 0:
            raise HTTPException(status_code=400, detail="Capacidade deve ser maior que zero.")

    flags = {
        "tem_wifi": _parse_bool(data.get("tem_wifi"), vessel["tem_wifi"]),
        "aceita_cartao_passagem": _parse_bool(
            data.get("aceita_cartao_passagem"), vessel["aceita_cartao_passagem"]
        ),
        "aceita_cartao_lanchonete": _parse_bool(
            data.get("aceita_cartao_lanchonete"), vessel["aceita_cartao_lanchonete"]
        ),
        "serve_janta": _parse_bool(data.get("serve_janta"), vessel["serve_janta"]),
        "tem_coletes": _parse_bool(data.get("tem_coletes"), vessel["tem_coletes"]),
        "tem_banheiro": _parse_bool(data.get("tem_banheiro"), vessel["tem_banheiro"]),
        "tem_camarote": _parse_bool(data.get("tem_camarote"), vessel["tem_camarote"]),
    }

    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE embarcacoes
            SET
                nome = %s,
                tipo = %s,
                capacidade = %s,
                nome_piloto = %s,
                foto_url = %s,
                descricao = %s,
                tem_wifi = %s,
                aceita_cartao_passagem = %s,
                aceita_cartao_lanchonete = %s,
                serve_janta = %s,
                tem_coletes = %s,
                tem_banheiro = %s,
                tem_camarote = %s
            WHERE id = %s AND usuario_id = %s
            RETURNING *
            """,
            (
                nome,
                tipo,
                capacidade,
                nome_piloto,
                foto_url,
                descricao,
                flags["tem_wifi"],
                flags["aceita_cartao_passagem"],
                flags["aceita_cartao_lanchonete"],
                flags["serve_janta"],
                flags["tem_coletes"],
                flags["tem_banheiro"],
                flags["tem_camarote"],
                embarcacao_id,
                vessel["usuario_id"],
            ),
        )
        updated = cur.fetchone()

    if not updated:
        raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

    _sync_vessel_amenities(conn, embarcacao_id, flags)
    updated["criado_em"] = updated["criado_em"].isoformat() if updated["criado_em"] else ""
    return {"embarcacao": updated}


@app.post("/api/v1/operador/viagens", status_code=status.HTTP_201_CREATED)
def criar_viagem_operador(
    payload: OperadorViagemRequest,
    user: dict[str, Any] = Depends(require_roles("embarcacao", "admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id, usuario_id, status_aprovacao FROM embarcacoes WHERE id = %s",
            (payload.embarcacao_id,),
        )
        vessel = cur.fetchone()

        if not vessel:
            raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

        if vessel["usuario_id"] != user["id"] and user["perfil"] != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Você não possui permissão para publicar viagens nesta embarcação.",
            )

        if vessel["status_aprovacao"] != "aprovada":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A embarcação precisa estar aprovada antes de publicar viagens.",
            )

        cur.execute("SELECT id FROM rotas WHERE id = %s AND ativa = TRUE", (payload.rota_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Rota não encontrada ou inativa.")

        vagas_disp = (
            payload.vagas_disponiveis
            if payload.vagas_disponiveis is not None
            else payload.vagas_totais
        )
        if vagas_disp > payload.vagas_totais:
            raise HTTPException(
                status_code=400,
                detail="Vagas disponíveis não podem exceder as vagas totais.",
            )

        if vagas_disp == 0:
            trip_status = "esgotado"
        elif vagas_disp <= 10 or vagas_disp <= max(1, int(payload.vagas_totais * 0.15)):
            trip_status = "poucas_vagas"
        else:
            trip_status = "disponivel"

        cur.execute(
            """
            INSERT INTO viagens (
                embarcacao_id, rota_id, data_partida, hora_partida,
                hora_chegada_estimada, preco_informativo,
                vagas_totais, vagas_disponiveis, status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                payload.embarcacao_id,
                payload.rota_id,
                payload.data_partida,
                payload.hora_partida,
                payload.hora_chegada_estimada,
                payload.preco_informativo,
                payload.vagas_totais,
                vagas_disp,
                trip_status,
            ),
        )
        created = cur.fetchone()

    return {
        "viagem": {
            "id": created["id"],
            "embarcacao_id": created["embarcacao_id"],
            "rota_id": created["rota_id"],
            "data_partida": _fmt_date(created["data_partida"]),
            "hora_partida": _fmt_time(created["hora_partida"]),
            "hora_chegada_estimada": _fmt_time(created["hora_chegada_estimada"]),
            "preco_informativo": float(created["preco_informativo"]),
            "vagas_totais": created["vagas_totais"],
            "vagas_disponiveis": created["vagas_disponiveis"],
            "status": created["status"],
        }
    }


# ============================================================================
# Painel Administrativo (Moderacao, Embarcacoes, Municipios e Portos)
# ============================================================================
def _log_audit(
    conn: psycopg.Connection,
    admin_id: int,
    acao: str,
    entidade: str,
    entidade_id: int,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO logs_auditoria (admin_id, acao, entidade, entidade_id)
            VALUES (%s, %s, %s, %s)
            """,
            (admin_id, acao, entidade, entidade_id),
        )


def _fetch_vessel_for_admin(
    conn: psycopg.Connection,
    embarcacao_id: int,
) -> Optional[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                e.*,
                u.nome AS operador_nome,
                u.email AS operador_email
            FROM embarcacoes e
            JOIN usuarios u ON u.id = e.usuario_id
            WHERE e.id = %s
            """,
            (embarcacao_id,),
        )
        return cur.fetchone()


@app.get("/api/v1/admin/resumo")
def obter_resumo_admin(
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """Visao geral do painel administrativo: operadores, barcos, rotas e viagens."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                (SELECT COUNT(*)::int FROM usuarios WHERE perfil = 'embarcacao') AS operadores,
                (SELECT COUNT(*)::int FROM embarcacoes WHERE LOWER(TRIM(status_aprovacao)) = 'aprovada') AS embarcacoes_aprovadas,
                (SELECT COUNT(*)::int FROM embarcacoes WHERE LOWER(TRIM(status_aprovacao)) = 'pendente') AS embarcacoes_pendentes,
                (SELECT COUNT(*)::int FROM rotas WHERE ativa = TRUE) AS rotas_ativas,
                (
                    SELECT COUNT(*)::int
                    FROM viagens v
                    JOIN embarcacoes e ON e.id = v.embarcacao_id
                    JOIN rotas r ON r.id = v.rota_id
                    WHERE LOWER(TRIM(e.status_aprovacao)) = 'aprovada'
                      AND r.ativa = TRUE
                      AND v.ativa = TRUE
                      AND v.data_partida >= CURRENT_DATE
                ) AS viagens_ativas
            """
        )
        totais = cur.fetchone()

        cur.execute(
            """
            SELECT
                u.id,
                u.nome,
                u.email,
                u.ativo,
                COUNT(e.id)::int AS total_embarcacoes
            FROM usuarios u
            LEFT JOIN embarcacoes e ON e.usuario_id = u.id
            WHERE u.perfil = 'embarcacao'
            GROUP BY u.id
            ORDER BY u.nome ASC
            """
        )
        operadores = cur.fetchall()

        cur.execute(
            """
            SELECT
                r.id,
                r.duracao_min,
                r.ativa,
                po.nome AS porto_origem,
                mo.nome AS municipio_origem,
                pd.nome AS porto_destino,
                md.nome AS municipio_destino
            FROM rotas r
            JOIN portos po ON po.id = r.porto_origem_id
            JOIN municipios mo ON mo.id = po.municipio_id
            JOIN portos pd ON pd.id = r.porto_destino_id
            JOIN municipios md ON md.id = pd.municipio_id
            WHERE r.ativa = TRUE
            ORDER BY mo.nome ASC, md.nome ASC
            """
        )
        rotas = cur.fetchall()

        cur.execute(
            """
            SELECT
                v.id,
                v.embarcacao_id,
                e.nome AS embarcacao_nome,
                mo.nome AS origem_municipio,
                md.nome AS destino_municipio,
                v.data_partida,
                v.hora_partida,
                v.hora_chegada_estimada,
                v.preco_informativo,
                v.vagas_disponiveis,
                v.vagas_totais,
                v.status
            FROM viagens v
            JOIN embarcacoes e ON e.id = v.embarcacao_id
            JOIN rotas r ON r.id = v.rota_id
            JOIN portos po ON po.id = r.porto_origem_id
            JOIN municipios mo ON mo.id = po.municipio_id
            JOIN portos pd ON pd.id = r.porto_destino_id
            JOIN municipios md ON md.id = pd.municipio_id
            WHERE LOWER(TRIM(e.status_aprovacao)) = 'aprovada'
              AND r.ativa = TRUE
              AND v.ativa = TRUE
              AND v.data_partida >= CURRENT_DATE
            ORDER BY v.data_partida ASC, v.hora_partida ASC, v.id ASC
            """
        )
        viagens_raw = cur.fetchall()

    viagens = [
        {
            "id": v["id"],
            "embarcacao_id": v["embarcacao_id"],
            "embarcacao_nome": v["embarcacao_nome"],
            "origem_municipio": v["origem_municipio"],
            "destino_municipio": v["destino_municipio"],
            "data_partida": _fmt_date(v["data_partida"]),
            "hora_partida": _fmt_time(v["hora_partida"]),
            "hora_chegada_estimada": _fmt_time(v["hora_chegada_estimada"]),
            "preco_informativo": float(v["preco_informativo"]),
            "vagas_disponiveis": v["vagas_disponiveis"],
            "vagas_totais": v["vagas_totais"],
            "status": v["status"],
        }
        for v in viagens_raw
    ]

    return {
        "totais": totais,
        "operadores": operadores,
        "rotas": rotas,
        "viagens": viagens,
    }


@app.get("/api/v1/admin/embarcacoes")
def listar_embarcacoes_admin(
    status_filtro: Optional[str] = Query(default=None, alias="status", max_length=20),
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """Central de moderacao: lista todas as embarcacoes com filtro por status.

    O filtro evita que um barco aprovado "suma" da tela: pendentes, aprovadas,
    reprovadas e todas continuam acessiveis ao administrador.
    """
    valid_status = {"pendente", "aprovada", "reprovada"}
    status_norm = (status_filtro or "").strip().lower()
    where_sql = ""
    params: list[Any] = []
    if status_norm in valid_status:
        where_sql = "WHERE e.status_aprovacao = %s"
        params.append(status_norm)

    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT
                e.*,
                u.nome AS operador_nome,
                u.email AS operador_email,
                COALESCE(av.nota_media, 0)::numeric(3,1) AS nota_media,
                COALESCE(av.total_avaliacoes, 0) AS total_avaliacoes,
                (
                    SELECT COUNT(*)::int FROM viagens v
                    WHERE v.embarcacao_id = e.id
                ) AS total_viagens
            FROM embarcacoes e
            JOIN usuarios u ON u.id = e.usuario_id
            LEFT JOIN (
                SELECT
                    embarcacao_id,
                    ROUND(AVG(nota)::numeric, 1) AS nota_media,
                    COUNT(*)::int AS total_avaliacoes
                FROM avaliacoes
                GROUP BY embarcacao_id
            ) av ON av.embarcacao_id = e.id
            {where_sql}
            ORDER BY
                CASE e.status_aprovacao
                    WHEN 'pendente' THEN 0
                    WHEN 'aprovada' THEN 1
                    ELSE 2
                END,
                e.criado_em DESC, e.id DESC
            """,
            tuple(params),
        )
        vessels = cur.fetchall()

        cur.execute(
            """
            SELECT status_aprovacao, COUNT(*)::int AS total
            FROM embarcacoes
            GROUP BY status_aprovacao
            """
        )
        counts_rows = cur.fetchall()

        cur.execute(
            """
            SELECT
                l.id,
                l.acao,
                l.entidade,
                l.entidade_id,
                l.criado_em,
                u.nome AS admin_nome
            FROM logs_auditoria l
            JOIN usuarios u ON u.id = l.admin_id
            ORDER BY l.criado_em DESC, l.id DESC
            LIMIT 20
            """
        )
        logs = cur.fetchall()

    counts = {"pendente": 0, "aprovada": 0, "reprovada": 0}
    for row in counts_rows:
        counts[row["status_aprovacao"]] = int(row["total"])
    counts["todas"] = counts["pendente"] + counts["aprovada"] + counts["reprovada"]
    
    def _serialize_vessel_row(row: dict[str, Any] | None) -> dict[str, Any]:
        if not row:
            return {}
    data = dict(row)
    for key, value in list(data.items()):
        if hasattr(value, "isoformat"):
            data[key] = value.isoformat()
        elif isinstance(value, (bytes, bytearray)):
            data[key] = value.decode("utf-8", errors="replace")
    return data

    return {
        "embarcacoes": [
            {   
                **_serialize_vessel_row(v),
                "operador_nome": v["operador_nome"],
                "operador_email": v["operador_email"],
                "total_viagens": int(v["total_viagens"] or 0),
            }
            for v in vessels
        ],
        "counts": counts,
        "logs": [
            {
                **l,
                "criado_em": l["criado_em"].isoformat() if l["criado_em"] else "",
            }
            for l in logs
        ],
    }


@app.get("/api/v1/admin/pendentes")
def listar_pendentes_admin(
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """Compatibilidade: retorna apenas pendentes (usado em versoes antigas)."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                e.*,
                u.nome AS operador_nome,
                u.email AS operador_email
            FROM embarcacoes e
            JOIN usuarios u ON u.id = e.usuario_id
            WHERE e.status_aprovacao = 'pendente'
            ORDER BY e.criado_em ASC, e.id ASC
            """
        )
        pendentes = cur.fetchall()

        cur.execute(
            """
            SELECT
                l.id,
                l.acao,
                l.entidade,
                l.entidade_id,
                l.criado_em,
                u.nome AS admin_nome
            FROM logs_auditoria l
            JOIN usuarios u ON u.id = l.admin_id
            ORDER BY l.criado_em DESC, l.id DESC
            LIMIT 20
            """
        )
        logs = cur.fetchall()

    return {
        "pendentes": [
            {
                **p,
                "criado_em": p["criado_em"].isoformat() if p["criado_em"] else "",
            }
            for p in pendentes
        ],
        "logs": [
            {
                **l,
                "criado_em": l["criado_em"].isoformat() if l["criado_em"] else "",
            }
            for l in logs
        ],
    }


def _moderate_vessel(
    embarcacao_id: int,
    new_status: ApprovalStatus,
    acao: str,
    admin_user: dict[str, Any],
    conn: psycopg.Connection,
    motivo: str = "",
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE embarcacoes
            SET status_aprovacao = %s,
                motivo_moderacao = CASE
                    WHEN %s = 'aprovada' THEN ''
                    ELSE %s
                END
            WHERE id = %s
            RETURNING id, nome, status_aprovacao, motivo_moderacao
            """,
            (new_status, new_status, motivo.strip(), embarcacao_id),
        )
        updated = cur.fetchone()
        if not updated:
            raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

    _log_audit(conn, admin_user["id"], acao, "embarcacao", embarcacao_id)
    return {
        "embarcacao": updated,
        "mensagem": f"Embarcação {new_status} com sucesso.",
    }


@app.patch("/api/v1/admin/embarcacoes/{embarcacao_id}/status")
def moderar_embarcacao_admin(
    embarcacao_id: int,
    payload: ModeracaoRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    if payload.status == "reprovada" and not payload.motivo.strip():
        raise HTTPException(
            status_code=400,
            detail="Informe o motivo da reprovação/suspensão para o operador.",
        )
    acao_map = {
        "aprovada": "aprovar_embarcacao",
        "reprovada": "reprovar_embarcacao",
        "pendente": "reabrir_moderacao_embarcacao",
    }
    return _moderate_vessel(
        embarcacao_id,
        payload.status,
        acao_map[payload.status],
        user,
        conn,
        payload.motivo,
    )


@app.post("/api/v1/admin/embarcacoes/{embarcacao_id}/aprovar")
def aprovar_embarcacao(
    embarcacao_id: int,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    return _moderate_vessel(embarcacao_id, "aprovada", "aprovar_embarcacao", user, conn)


@app.post("/api/v1/admin/embarcacoes/{embarcacao_id}/reprovar")
def reprovar_embarcacao(
    embarcacao_id: int,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    return _moderate_vessel(
        embarcacao_id,
        "reprovada",
        "reprovar_embarcacao",
        user,
        conn,
        motivo="Reprovada na moderação.",
    )


@app.put("/api/v1/admin/embarcacoes/{embarcacao_id}")
async def editar_embarcacao_admin(
    embarcacao_id: int,
    request: Request,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """Edicao completa de qualquer embarcacao pelo administrador.

    Aceita JSON ou multipart (com foto). Sempre sincroniza comodidades,
    status de aprovacao, motivo e destaque.
    """
    vessel = _fetch_vessel_for_admin(conn, embarcacao_id)
    if not vessel:
        raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

    data, upload_file = await _extract_vessel_payload(request)

    nome = _clean_text(data.get("nome"), vessel["nome"])
    tipo = _clean_text(data.get("tipo"), vessel["tipo"])
    nome_piloto = _clean_text(data.get("nome_piloto"), vessel["nome_piloto"])
    descricao = (
        ""
        if data.get("descricao") is None and "descricao" in data
        else _clean_text(data.get("descricao"), vessel["descricao"])
    )

    capacidade = vessel["capacidade"]
    if "capacidade" in data and str(data.get("capacidade", "")).strip():
        try:
            capacidade = int(data["capacidade"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Capacidade inválida.")
        if capacidade <= 0:
            raise HTTPException(status_code=400, detail="Capacidade deve ser maior que zero.")

    status_aprovacao = str(
        data.get("status_aprovacao", vessel["status_aprovacao"])
    ).strip().lower()
    if status_aprovacao not in {"pendente", "aprovada", "reprovada"}:
        raise HTTPException(status_code=400, detail="Status de aprovação inválido.")

    foto_url = vessel["foto_url"]
    if upload_file is not None:
        foto_url = await _save_vessel_photo(upload_file)
    elif isinstance(data.get("foto_url"), str) and data["foto_url"].strip():
        foto_url = data["foto_url"].strip()

    flags = {
        "tem_wifi": _parse_bool(data.get("tem_wifi"), vessel["tem_wifi"]),
        "aceita_cartao_passagem": _parse_bool(
            data.get("aceita_cartao_passagem"), vessel["aceita_cartao_passagem"]
        ),
        "aceita_cartao_lanchonete": _parse_bool(
            data.get("aceita_cartao_lanchonete"), vessel["aceita_cartao_lanchonete"]
        ),
        "serve_janta": _parse_bool(data.get("serve_janta"), vessel["serve_janta"]),
        "tem_coletes": _parse_bool(data.get("tem_coletes"), vessel["tem_coletes"]),
        "tem_banheiro": _parse_bool(data.get("tem_banheiro"), vessel["tem_banheiro"]),
        "tem_camarote": _parse_bool(data.get("tem_camarote"), vessel["tem_camarote"]),
    }

    motivo = (
        str(data["motivo_moderacao"]).strip()
        if "motivo_moderacao" in data and data["motivo_moderacao"] is not None
        else vessel["motivo_moderacao"]
    )
    destaque = _parse_bool(data.get("destaque"), vessel["destaque"])

    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE embarcacoes
            SET
                nome = %s,
                tipo = %s,
                capacidade = %s,
                nome_piloto = %s,
                foto_url = %s,
                descricao = %s,
                status_aprovacao = %s,
                motivo_moderacao = %s,
                destaque = %s,
                tem_wifi = %s,
                aceita_cartao_passagem = %s,
                aceita_cartao_lanchonete = %s,
                serve_janta = %s,
                tem_coletes = %s,
                tem_banheiro = %s,
                tem_camarote = %s
            WHERE id = %s
            RETURNING *
            """,
            (
                nome,
                tipo,
                capacidade,
                nome_piloto,
                foto_url,
                descricao,
                status_aprovacao,
                motivo,
                destaque,
                flags["tem_wifi"],
                flags["aceita_cartao_passagem"],
                flags["aceita_cartao_lanchonete"],
                flags["serve_janta"],
                flags["tem_coletes"],
                flags["tem_banheiro"],
                flags["tem_camarote"],
                embarcacao_id,
            ),
        )
        updated = cur.fetchone()

    _sync_vessel_amenities(conn, embarcacao_id, flags)
    _log_audit(conn, user["id"], "editar_embarcacao", "embarcacao", embarcacao_id)

    return {"embarcacao": _serialize_vessel_row(updated), "mensagem": "Embarcação atualizada."} # type: ignore


@app.post("/api/v1/admin/viagens", status_code=status.HTTP_201_CREATED)
def criar_viagem_admin(
    payload: OperadorViagemRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    """Cria uma viagem para qualquer embarcacao (admin nao exige aprovacao)."""
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM embarcacoes WHERE id = %s", (payload.embarcacao_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Embarcação não encontrada.")
        cur.execute("SELECT id FROM rotas WHERE id = %s", (payload.rota_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Rota não encontrada.")

        vagas_disp = (
            payload.vagas_disponiveis
            if payload.vagas_disponiveis is not None
            else payload.vagas_totais
        )
        if vagas_disp > payload.vagas_totais:
            raise HTTPException(
                status_code=400,
                detail="Vagas disponíveis não podem exceder as vagas totais.",
            )
        if vagas_disp == 0:
            trip_status = "esgotado"
        elif vagas_disp <= 10 or vagas_disp <= max(1, int(payload.vagas_totais * 0.15)):
            trip_status = "poucas_vagas"
        else:
            trip_status = "disponivel"

        cur.execute(
            """
            INSERT INTO viagens (
                embarcacao_id, rota_id, data_partida, hora_partida,
                hora_chegada_estimada, preco_informativo,
                vagas_totais, vagas_disponiveis, status
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                payload.embarcacao_id,
                payload.rota_id,
                payload.data_partida,
                payload.hora_partida,
                payload.hora_chegada_estimada,
                payload.preco_informativo,
                payload.vagas_totais,
                vagas_disp,
                trip_status,
            ),
        )
        created = cur.fetchone()

    _log_audit(conn, user["id"], "criar_viagem", "viagem", created["id"])
    return {"viagem": created, "mensagem": "Viagem cadastrada com sucesso."}


@app.patch("/api/v1/admin/viagens/{viagem_id}")
def atualizar_viagem_admin(
    viagem_id: int,
    payload: dict[str, Any],
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM viagens WHERE id = %s", (viagem_id,))
        trip = cur.fetchone()
        if not trip:
            raise HTTPException(status_code=404, detail="Viagem não encontrada.")

        ativa = _parse_bool(payload.get("ativa"), trip["ativa"])
        cur.execute(
            "UPDATE viagens SET ativa = %s WHERE id = %s RETURNING id, ativa",
            (ativa, viagem_id),
        )
        updated = cur.fetchone()

    _log_audit(
        conn,
        user["id"],
        "ativar_viagem" if ativa else "desativar_viagem",
        "viagem",
        viagem_id,
    )
    return {"viagem": updated, "mensagem": "Viagem atualizada com sucesso."}


# ----------------------------------------------------------------------------
# Municipios (CRUD admin) + leitura publica
# ----------------------------------------------------------------------------
def _serialize_municipio(row: dict[str, Any]) -> dict[str, Any]:
    regiao_val = row.get("regiao_integracao") or row.get("regiao") or ""
    return {
        "id": row["id"],
        "nome": row["nome"],
        "uf": row["uf"],
        "regiao_integracao": regiao_val,
        "regiao": regiao_val,
        "descricao": row.get("descricao") or "",
        "bandeira_url": row.get("bandeira_url"),
        "imagem_url": row.get("imagem_url"),
        "latitude": float(row["latitude"]) if row.get("latitude") is not None else None,
        "longitude": float(row["longitude"]) if row.get("longitude") is not None else None,
        "ativo": bool(row.get("ativo", True)),
        "total_portos": int(row.get("total_portos") or 0),
    }


@app.get("/api/v1/municipios")
def listar_municipios_publico(
    incluir_inativos: bool = False,
    user: Optional[dict[str, Any]] = Depends(get_current_user_optional),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    is_admin = bool(user and user["perfil"] == "admin")
    where_sql = "" if (incluir_inativos and is_admin) else "WHERE m.ativo = TRUE"
    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT
                m.*,
                COUNT(p.id)::int AS total_portos
            FROM municipios m
            LEFT JOIN portos p ON p.municipio_id = m.id
            {where_sql}
            GROUP BY m.id
            ORDER BY m.nome ASC
            """
        )
        return [_serialize_municipio(row) for row in cur.fetchall()]


@app.get("/api/v1/admin/municipios")
def listar_municipios_admin(
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                m.*,
                COUNT(p.id)::int AS total_portos
            FROM municipios m
            LEFT JOIN portos p ON p.municipio_id = m.id
            GROUP BY m.id
            ORDER BY m.ativo DESC, m.nome ASC
            """
        )
        return [_serialize_municipio(row) for row in cur.fetchall()]


@app.post("/api/v1/admin/municipios", status_code=status.HTTP_201_CREATED)
def criar_municipio_admin(
    payload: MunicipioRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id FROM municipios WHERE lower(nome) = lower(%s) AND uf = %s",
            (payload.nome.strip(), payload.uf.strip().upper()),
        )
        if cur.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Já existe um município com este nome e UF.",
            )
        regiao_val = (payload.regiao_integracao or payload.regiao or "").strip()
        cur.execute(
            """
            INSERT INTO municipios (
                nome, uf, regiao_integracao, descricao, imagem_url, latitude, longitude, ativo
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                payload.nome.strip(),
                payload.uf.strip().upper(),
                regiao_val,
                payload.descricao.strip(),
                (payload.imagem_url or "").strip() or None,
                payload.latitude,
                payload.longitude,
                payload.ativo,
            ),
        )
        created = cur.fetchone()

    _log_audit(conn, user["id"], "criar_municipio", "municipio", created["id"])
    return {"municipio": _serialize_municipio(created), "mensagem": "Município criado."}


@app.put("/api/v1/admin/municipios/{municipio_id}")
def atualizar_municipio_admin(
    municipio_id: int,
    payload: MunicipioRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id FROM municipios
            WHERE lower(nome) = lower(%s) AND uf = %s AND id <> %s
            """,
            (payload.nome.strip(), payload.uf.strip().upper(), municipio_id),
        )
        if cur.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Já existe outro município com este nome e UF.",
            )
        regiao_val = (payload.regiao_integracao or payload.regiao or "").strip()
        cur.execute(
            """
            UPDATE municipios
            SET nome = %s,
                uf = %s,
                regiao_integracao = %s,
                descricao = %s,
                imagem_url = %s,
                latitude = %s,
                longitude = %s,
                ativo = %s
            WHERE id = %s
            RETURNING *
            """,
            (
                payload.nome.strip(),
                payload.uf.strip().upper(),
                regiao_val,
                payload.descricao.strip(),
                (payload.imagem_url or "").strip() or None,
                payload.latitude,
                payload.longitude,
                payload.ativo,
                municipio_id,
            ),
        )
        updated = cur.fetchone()

    if not updated:
        raise HTTPException(status_code=404, detail="Município não encontrado.")

    _log_audit(conn, user["id"], "editar_municipio", "municipio", municipio_id)
    return {"municipio": _serialize_municipio(updated), "mensagem": "Município atualizado."}


@app.delete("/api/v1/admin/municipios/{municipio_id}")
def remover_municipio_admin(
    municipio_id: int,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*)::int AS total FROM portos WHERE municipio_id = %s",
            (municipio_id,),
        )
        row = cur.fetchone()
        if row and int(row["total"]) > 0:
            raise HTTPException(
                status_code=409,
                detail=(
                    "Este município possui portos vinculados. Desative-o em vez de remover, "
                    "ou remova os portos primeiro."
                ),
            )
        cur.execute(
            "DELETE FROM municipios WHERE id = %s RETURNING id",
            (municipio_id,),
        )
        deleted = cur.fetchone()

    if not deleted:
        raise HTTPException(status_code=404, detail="Município não encontrado.")

    _log_audit(conn, user["id"], "remover_municipio", "municipio", municipio_id)
    return {"mensagem": "Município removido com sucesso."}


# ----------------------------------------------------------------------------
# Portos / Terminais (CRUD admin) + leitura publica por municipio
# ----------------------------------------------------------------------------
def _serialize_porto(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "municipio_id": row["municipio_id"],
        "municipio_nome": row.get("municipio_nome"),
        "nome": row["nome"],
        "endereco": row["endereco"],
        "ponto_embarque": row.get("ponto_embarque") or "",
        "observacoes": row.get("observacoes") or "",
        "mapa_url": row.get("mapa_url"),
        "ativo": bool(row.get("ativo", True)),
    }


@app.get("/api/v1/portos")
def listar_portos_publico(
    municipio_id: Optional[int] = Query(default=None, gt=0),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    conditions = ["p.ativo = TRUE", "m.ativo = TRUE"]
    params: list[Any] = []
    if municipio_id is not None:
        conditions.append("p.municipio_id = %s")
        params.append(municipio_id)
    where_sql = " AND ".join(conditions)

    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT p.*, m.nome AS municipio_nome
            FROM portos p
            JOIN municipios m ON m.id = p.municipio_id
            WHERE {where_sql}
            ORDER BY m.nome ASC, p.nome ASC
            """,
            tuple(params),
        )
        return [_serialize_porto(row) for row in cur.fetchall()]


@app.get("/api/v1/admin/portos")
def listar_portos_admin(
    municipio_id: Optional[int] = Query(default=None, gt=0),
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    conditions = []
    params: list[Any] = []
    if municipio_id is not None:
        conditions.append("p.municipio_id = %s")
        params.append(municipio_id)
    where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    with conn.cursor() as cur:
        cur.execute(
            f"""
            SELECT p.*, m.nome AS municipio_nome, m.uf AS municipio_uf
            FROM portos p
            JOIN municipios m ON m.id = p.municipio_id
            {where_sql}
            ORDER BY m.nome ASC, p.ativo DESC, p.nome ASC
            """,
            tuple(params),
        )
        portos = cur.fetchall()
        cur.execute(
            """
            SELECT
                e.id, e.porto_id, e.nome, e.tipo, e.capacidade, e.status_aprovacao,
                u.nome AS operador_nome
            FROM embarcacoes e
            JOIN usuarios u ON u.id = e.usuario_id
            WHERE e.porto_id IS NOT NULL
            ORDER BY e.nome ASC
            """
        )
        vessels_by_port: dict[int, list[dict[str, Any]]] = {}
        for v in cur.fetchall():
            pid = v["porto_id"]
            vessels_by_port.setdefault(pid, []).append(
                {
                    "id": v["id"],
                    "nome": v["nome"],
                    "tipo": v["tipo"],
                    "capacidade": v["capacidade"],
                    "status_aprovacao": v["status_aprovacao"],
                    "operador_nome": v["operador_nome"],
                }
            )

    result: list[dict[str, Any]] = []
    for row in portos:
        serialized = _serialize_porto(row)
        serialized["municipio_uf"] = row.get("municipio_uf") or "PA"
        linked = vessels_by_port.get(row["id"], [])
        serialized["total_embarcacoes"] = len(linked)
        serialized["embarcacoes"] = linked
        result.append(serialized)
    return result


@app.post("/api/v1/admin/portos/{porto_id}/embarcacoes")
def vincular_embarcacao_porto_admin(
    porto_id: int,
    payload: PortoEmbarcacaoRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute("SELECT id, nome FROM portos WHERE id = %s", (porto_id,))
        porto = cur.fetchone()
        if not porto:
            raise HTTPException(status_code=404, detail="Porto não encontrado.")

        cur.execute("SELECT id, nome FROM embarcacoes WHERE id = %s", (payload.embarcacao_id,))
        vessel = cur.fetchone()
        if not vessel:
            raise HTTPException(status_code=404, detail="Embarcação não encontrada.")

        cur.execute(
            "UPDATE embarcacoes SET porto_id = %s WHERE id = %s",
            (porto_id, payload.embarcacao_id),
        )

    _log_audit(conn, user["id"], "vincular_embarcacao_porto", "porto", porto_id)
    return {"mensagem": f"{vessel['nome']} vinculada ao {porto['nome']}."}


@app.delete("/api/v1/admin/portos/{porto_id}/embarcacoes/{embarcacao_id}")
def desvincular_embarcacao_porto_admin(
    porto_id: int,
    embarcacao_id: int,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE embarcacoes SET porto_id = NULL WHERE id = %s AND porto_id = %s RETURNING id, nome",
            (embarcacao_id, porto_id),
        )
        updated = cur.fetchone()
        if not updated:
            raise HTTPException(
                status_code=404,
                detail="Embarcação não está vinculada a este porto.",
            )

    _log_audit(conn, user["id"], "desvincular_embarcacao_porto", "porto", porto_id)
    return {"mensagem": f"{updated['nome']} desvinculada do porto."}


@app.post("/api/v1/admin/portos", status_code=status.HTTP_201_CREATED)
def criar_porto_admin(
    payload: PortoRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM municipios WHERE id = %s", (payload.municipio_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Município não encontrado.")
        cur.execute(
            """
            SELECT id FROM portos
            WHERE municipio_id = %s AND lower(nome) = lower(%s)
            """,
            (payload.municipio_id, payload.nome.strip()),
        )
        if cur.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Já existe um porto com este nome neste município.",
            )
        observacoes_val = (payload.observacoes_estrutura or "").strip()
        cur.execute(
            """
            INSERT INTO portos (
                municipio_id, nome, endereco, ponto_embarque,
                observacoes_estrutura, mapa_url,
                tem_cobertura, tem_acessibilidade, tem_bilheteria, ativo
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                payload.municipio_id,
                payload.nome.strip(),
                payload.endereco.strip(),
                payload.ponto_embarque.strip(),
                observacoes_val,
                (payload.mapa_url or "").strip() or None,
                payload.tem_cobertura,
                payload.tem_acessibilidade,
                payload.tem_bilheteria,
                payload.ativo,
            ),
        )
        created = cur.fetchone()

    _log_audit(conn, user["id"], "criar_porto", "porto", created["id"])
    return {"porto": _serialize_porto(created), "mensagem": "Porto cadastrado com sucesso."}


@app.put("/api/v1/admin/portos/{porto_id}")
def atualizar_porto_admin(
    porto_id: int,
    payload: PortoRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM municipios WHERE id = %s", (payload.municipio_id,))
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Município não encontrado.")
        cur.execute(
            """
            SELECT id FROM portos
            WHERE municipio_id = %s AND lower(nome) = lower(%s) AND id <> %s
            """,
            (payload.municipio_id, payload.nome.strip(), porto_id),
        )
        if cur.fetchone():
            raise HTTPException(
                status_code=409,
                detail="Já existe outro porto com este nome neste município.",
            )
        observacoes_val = (payload.observacoes_estrutura or "").strip()
        cur.execute(
            """
            UPDATE portos
            SET municipio_id = %s,
                nome = %s,
                endereco = %s,
                ponto_embarque = %s,
                observacoes_estrutura = %s,
                mapa_url = %s,
                tem_cobertura = %s,
                tem_acessibilidade = %s,
                tem_bilheteria = %s,
                ativo = %s
            WHERE id = %s
            RETURNING *
            """,
            (
                payload.municipio_id,
                payload.nome.strip(),
                payload.endereco.strip(),
                payload.ponto_embarque.strip(),
                observacoes_val,
                (payload.mapa_url or "").strip() or None,
                payload.tem_cobertura,
                payload.tem_acessibilidade,
                payload.tem_bilheteria,
                payload.ativo,
                porto_id,
            ),
        )
        updated = cur.fetchone()

    if not updated:
        raise HTTPException(status_code=404, detail="Porto não encontrado.")

    _log_audit(conn, user["id"], "editar_porto", "porto", porto_id)
    return {"porto": _serialize_porto(updated), "mensagem": "Porto atualizado com sucesso."}


@app.patch("/api/v1/admin/portos/{porto_id}/status")
def alternar_status_porto_admin(
    porto_id: int,
    payload: dict[str, Any],
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    ativo = _parse_bool(payload.get("ativo"), True)
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE portos SET ativo = %s WHERE id = %s RETURNING id, ativo",
            (ativo, porto_id),
        )
        updated = cur.fetchone()

    if not updated:
        raise HTTPException(status_code=404, detail="Porto não encontrado.")

    _log_audit(
        conn,
        user["id"],
        "ativar_porto" if ativo else "desativar_porto",
        "porto",
        porto_id,
    )
    return {"porto": updated, "mensagem": "Status do porto atualizado."}


@app.post("/api/v1/admin/rotas", status_code=status.HTTP_201_CREATED)
def criar_rota_admin(
    payload: RotaRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    if payload.porto_origem_id == payload.porto_destino_id:
        raise HTTPException(
            status_code=400,
            detail="O porto de origem e o porto de destino devem ser diferentes.",
        )
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM portos WHERE id IN (%s, %s)",
                (payload.porto_origem_id, payload.porto_destino_id),
            )
            found = {row["id"] for row in cur.fetchall()}
            if payload.porto_origem_id not in found or payload.porto_destino_id not in found:
                raise HTTPException(
                    status_code=404,
                    detail="Porto de origem ou destino não encontrado.",
                )

            cur.execute(
                """
                INSERT INTO rotas (porto_origem_id, porto_destino_id, duracao_min, ativa)
                VALUES (%s, %s, %s, %s)
                RETURNING id
                """,
                (
                    payload.porto_origem_id,
                    payload.porto_destino_id,
                    payload.duracao_min,
                    payload.ativa,
                ),
            )
            new_id = cur.fetchone()["id"]
            cur.execute(
                """
                SELECT
                    r.id, r.porto_origem_id, r.porto_destino_id, r.duracao_min, r.ativa,
                    po.nome AS porto_origem, mo.nome AS municipio_origem,
                    pd.nome AS porto_destino, md.nome AS municipio_destino
                FROM rotas r
                JOIN portos po ON po.id = r.porto_origem_id
                JOIN municipios mo ON mo.id = po.municipio_id
                JOIN portos pd ON pd.id = r.porto_destino_id
                JOIN municipios md ON md.id = pd.municipio_id
                WHERE r.id = %s
                """,
                (new_id,),
            )
            created = cur.fetchone()
        _log_audit(conn, user["id"], "criar_rota", "rota", new_id)
        return {"rota": created, "mensagem": "Rota cadastrada com sucesso."}
    except HTTPException:
        raise
    except psycopg.Error as exc:
        conn.rollback()
        logger.exception("Erro ao criar rota: %s", exc)
        raise HTTPException(status_code=400, detail="Erro ao salvar rota no banco de dados.")


@app.put("/api/v1/admin/rotas/{rota_id}")
def atualizar_rota_admin(
    rota_id: int,
    payload: RotaRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> dict[str, Any]:
    if payload.porto_origem_id == payload.porto_destino_id:
        raise HTTPException(
            status_code=400,
            detail="O porto de origem e o porto de destino devem ser diferentes.",
        )
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM portos WHERE id IN (%s, %s)",
                (payload.porto_origem_id, payload.porto_destino_id),
            )
            found = {row["id"] for row in cur.fetchall()}
            if payload.porto_origem_id not in found or payload.porto_destino_id not in found:
                raise HTTPException(
                    status_code=404,
                    detail="Porto de origem ou destino não encontrado.",
                )

            cur.execute(
                """
                UPDATE rotas
                SET porto_origem_id = %s,
                    porto_destino_id = %s,
                    duracao_min = %s,
                    ativa = %s
                WHERE id = %s
                RETURNING id
                """,
                (
                    payload.porto_origem_id,
                    payload.porto_destino_id,
                    payload.duracao_min,
                    payload.ativa,
                    rota_id,
                ),
            )
            if not cur.fetchone():
                raise HTTPException(status_code=404, detail="Rota não encontrada.")

            cur.execute(
                """
                SELECT
                    r.id, r.porto_origem_id, r.porto_destino_id, r.duracao_min, r.ativa,
                    po.nome AS porto_origem, mo.nome AS municipio_origem,
                    pd.nome AS porto_destino, md.nome AS municipio_destino
                FROM rotas r
                JOIN portos po ON po.id = r.porto_origem_id
                JOIN municipios mo ON mo.id = po.municipio_id
                JOIN portos pd ON pd.id = r.porto_destino_id
                JOIN municipios md ON md.id = pd.municipio_id
                WHERE r.id = %s
                """,
                (rota_id,),
            )
            updated = cur.fetchone()
        _log_audit(conn, user["id"], "atualizar_rota", "rota", rota_id)
        return {"rota": updated, "mensagem": "Rota atualizada com sucesso."}
    except HTTPException:
        raise
    except psycopg.Error as exc:
        conn.rollback()
        logger.exception("Erro ao atualizar rota %s: %s", rota_id, exc)
        raise HTTPException(status_code=400, detail="Erro ao atualizar rota no banco de dados.")


@app.get("/api/v1/admin/logs")
def listar_logs_admin(
    user: dict[str, Any] = Depends(require_roles("admin")),
    conn: psycopg.Connection = Depends(get_db),
) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                l.id,
                l.acao,
                l.entidade,
                l.entidade_id,
                l.criado_em,
                u.nome AS admin_nome
            FROM logs_auditoria l
            JOIN usuarios u ON u.id = l.admin_id
            ORDER BY l.criado_em DESC, l.id DESC
            LIMIT 50
            """
        )
        return [
            {
                **l,
                "criado_em": l["criado_em"].isoformat() if l["criado_em"] else "",
            }
            for l in cur.fetchall()
        ]
