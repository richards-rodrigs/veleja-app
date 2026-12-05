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
