# Plataforma Fluvial Veleja — Backend & Banco de Dados

API REST em **FastAPI** com **PostgreSQL** para consulta de travessias fluviais, perfil detalhado de embarcações, lista de viagens salvas, portal do operador e moderação administrativa no Pará.

## Estrutura Versionada (Backend + SQL)

```text
veleja/
├── .env.example
├── .gitignore
├── README.md
├── sql/
│   ├── schema.sql
│   └── seed.sql
└── backend/
    ├── requirements.txt
    ├── main.py
    ├── database.py
    ├── auth.py
    └── uploads/
        └── embarcacoes/
            └── .gitkeep
```

## Variáveis de Ambiente (`.env`)

Crie o arquivo `.env` na raiz do projeto a partir do modelo:

```bash
cp .env.example .env
```

| Variável | Obrigatória | Descrição | Exemplo |
| --- | --- | --- | --- |
| `DATABASE_URL` | Sim | String de conexão do PostgreSQL | `postgresql://postgres:postgres@localhost:5432/veleja_web_db` |
| `SECRET_KEY` | Sim | Segredo usado para assinar cookies `HttpOnly` e sessão Starlette | `sua-chave-aleatoria-segura` |
| `FRONTEND_URL` | Sim | Origem permitida no CORS e redirecionamento após OAuth | `http://localhost:5173` |
| `GOOGLE_CLIENT_ID` | Não | Client ID do Google OAuth 2.0 (login social) | `123456.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Não | Client Secret do Google OAuth 2.0 | `GOCSPX-...` |
| `GOOGLE_REDIRECT_URI` | Não | Callback OAuth configurado no Google Cloud Console | `http://localhost:8000/api/v1/auth/google/callback` |

> **Segurança:** Nunca versione o arquivo `.env` nem chaves reais. O `.gitignore` já bloqueia `.env`, `*.log`, `backend/venv/`, `__pycache__/`, `*.pyc`, `.pytest_cache/` e os uploads locais em `backend/uploads/embarcacoes/*` (mantendo apenas `.gitkeep`).

## Passo a Passo: Subir PostgreSQL e Uvicorn

### 1. Iniciar o PostgreSQL e criar o banco
```bash
sudo systemctl enable --now postgresql
sudo -u postgres psql -c "CREATE DATABASE veleja_web_db;"
```

### 2. Aplicar o Schema e o Seed inicial
```bash
psql -h localhost -U postgres -d veleja_web_db -f sql/schema.sql
psql -h localhost -U postgres -d veleja_web_db -f sql/seed.sql
```

### 3. Configurar o ambiente Python e subir o Uvicorn
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Após subir, valide a saúde da API e a documentação interativa:
- Healthcheck: `http://localhost:8000/api/v1/health`
- Swagger UI: `http://localhost:8000/docs`

## Contas de Teste (Seed)

Todas as contas iniciais usam a senha **`veleja123`**:
- **Admin:** `admin@veleja.com.br`
- **Operador:** `operador@veleja.com.br`
- **Passageiro:** `passageiro@veleja.com.br`

## Endpoints Principais (`/api/v1`)

- `GET /api/v1/viagens?destino=...` — Lista viagens disponíveis de embarcações aprovadas
- `GET /api/v1/embarcacoes/{id}` — Perfil da embarcação, comodidades, avaliações e horários
- `POST /api/v1/auth/cadastro` | `POST /api/v1/auth/login` | `POST /api/v1/auth/logout` | `GET /api/v1/auth/me`
- `GET /api/v1/auth/google` | `GET /api/v1/auth/google/callback`
- `GET /api/v1/minhas-viagens` | `POST /api/v1/minhas-viagens/{viagem_id}` | `DELETE /api/v1/minhas-viagens/{viagem_id}`
- `GET /api/v1/operador/embarcacoes` | `POST /api/v1/operador/embarcacoes` | `PUT /api/v1/operador/embarcacoes/{id}` | `POST /api/v1/operador/viagens`
- `GET /api/v1/admin/pendentes` | `POST /api/v1/admin/embarcacoes/{id}/aprovar` | `POST /api/v1/admin/embarcacoes/{id}/reprovar`
