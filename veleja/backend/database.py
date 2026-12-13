import os
from contextlib import contextmanager
from pathlib import Path
from typing import Generator

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")
load_dotenv(Path(__file__).resolve().parent / ".env")

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/veleja_web_db",
)


@contextmanager
def db_connection() -> Generator[psycopg.Connection, None, None]:
    """Abre conexão PostgreSQL com retorno em dicionários e controle transacional."""
    conn = psycopg.connect(DATABASE_URL, row_factory=dict_row)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def get_db() -> Generator[psycopg.Connection, None, None]:
    """Dependência FastAPI para injetar conexão por requisição."""
    with db_connection() as conn:
        yield conn


def ensure_schema_migrations() -> None:
    """Aplica migrações idempotentes sem apagar dados existentes."""
    statements = [
        # Municipios: campos completos para gestao administrativa
        "ALTER TABLE municipios ADD COLUMN IF NOT EXISTS regiao_integracao VARCHAR(100) NOT NULL DEFAULT ''",
        "ALTER TABLE municipios ADD COLUMN IF NOT EXISTS descricao TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE municipios ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION",
        "ALTER TABLE municipios ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION",
        "ALTER TABLE municipios ADD COLUMN IF NOT EXISTS imagem_url VARCHAR(500)",
        "ALTER TABLE municipios ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE",
        # Portos: ponto de embarque e estrutura
        "ALTER TABLE portos ADD COLUMN IF NOT EXISTS ponto_embarque VARCHAR(200) NOT NULL DEFAULT ''",
        "ALTER TABLE portos ADD COLUMN IF NOT EXISTS observacoes_estrutura TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE portos ADD COLUMN IF NOT EXISTS tem_cobertura BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE portos ADD COLUMN IF NOT EXISTS tem_acessibilidade BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE portos ADD COLUMN IF NOT EXISTS tem_bilheteria BOOLEAN NOT NULL DEFAULT FALSE",
        # Embarcacoes: motivo de moderacao, destaque, porto base e status 'suspensa'
        "ALTER TABLE embarcacoes ADD COLUMN IF NOT EXISTS porto_id INTEGER REFERENCES portos(id) ON DELETE SET NULL",
        "ALTER TABLE embarcacoes ADD COLUMN IF NOT EXISTS motivo_moderacao TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE embarcacoes ADD COLUMN IF NOT EXISTS destaque BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE embarcacoes DROP CONSTRAINT IF EXISTS embarcacoes_status_aprovacao_check",
        """
        ALTER TABLE embarcacoes
        ADD CONSTRAINT embarcacoes_status_aprovacao_check
        CHECK (status_aprovacao IN ('pendente', 'aprovada', 'reprovada', 'suspensa'))
        """,
    ]
    with db_connection() as conn:
        with conn.cursor() as cur:
            for sql in statements:
                cur.execute(sql)
            # Se nao houver nenhuma viagem publica futura (ex.: seed antigo no passado),
            # atualiza apenas as viagens iniciais do seed (id <= 6) para datas atuais.
            cur.execute(
                """
                SELECT COUNT(*)::int AS total
                FROM viagens v
                JOIN embarcacoes e ON e.id = v.embarcacao_id
                JOIN rotas r ON r.id = v.rota_id
                WHERE LOWER(TRIM(e.status_aprovacao)) = 'aprovada'
                  AND r.ativa = TRUE
                  AND v.ativa = TRUE
                  AND v.data_partida >= CURRENT_DATE
                """
            )
            row = cur.fetchone()
            if row and row["total"] == 0:
                cur.execute(
                    """
                    UPDATE viagens
                    SET data_partida = CASE
                        WHEN id = 5 THEN CURRENT_DATE + INTERVAL '1 day'
                        ELSE CURRENT_DATE
                    END
                    WHERE id <= 6 AND data_partida < CURRENT_DATE
                    """
                )
