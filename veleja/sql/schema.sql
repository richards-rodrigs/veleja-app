-- ============================================================================
-- Plataforma Fluvial Veleja - Schema PostgreSQL (11 tabelas normalizadas)
-- ============================================================================

CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    senha_hash VARCHAR(255),
    google_id VARCHAR(128) UNIQUE,
    perfil VARCHAR(20) NOT NULL DEFAULT 'passageiro'
        CHECK (perfil IN ('passageiro', 'embarcacao', 'admin')),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS municipios (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(120) NOT NULL,
    uf CHAR(2) NOT NULL DEFAULT 'PA',
    bandeira_url VARCHAR(255),
    CONSTRAINT uq_municipio_uf UNIQUE (nome, uf)
);

CREATE TABLE IF NOT EXISTS portos (
    id SERIAL PRIMARY KEY,
    municipio_id INTEGER NOT NULL REFERENCES municipios(id) ON DELETE RESTRICT,
    nome VARCHAR(160) NOT NULL,
    endereco VARCHAR(255) NOT NULL,
    mapa_url VARCHAR(500),
    ativo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS embarcacoes (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nome VARCHAR(120) NOT NULL,
    tipo VARCHAR(80) NOT NULL,
    capacidade INTEGER NOT NULL CHECK (capacidade > 0),
    nome_piloto VARCHAR(120) NOT NULL,
    foto_url VARCHAR(500),
    descricao TEXT NOT NULL DEFAULT '',
    tem_wifi BOOLEAN NOT NULL DEFAULT FALSE,
    aceita_cartao_passagem BOOLEAN NOT NULL DEFAULT FALSE,
    aceita_cartao_lanchonete BOOLEAN NOT NULL DEFAULT FALSE,
    serve_janta BOOLEAN NOT NULL DEFAULT FALSE,
    tem_coletes BOOLEAN NOT NULL DEFAULT TRUE,
    tem_banheiro BOOLEAN NOT NULL DEFAULT TRUE,
    tem_camarote BOOLEAN NOT NULL DEFAULT FALSE,
    status_aprovacao VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status_aprovacao IN ('pendente', 'aprovada', 'reprovada')),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rotas (
    id SERIAL PRIMARY KEY,
    porto_origem_id INTEGER NOT NULL REFERENCES portos(id) ON DELETE RESTRICT,
    porto_destino_id INTEGER NOT NULL REFERENCES portos(id) ON DELETE RESTRICT,
    duracao_min INTEGER NOT NULL CHECK (duracao_min > 0),
    ativa BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_rotas_portos_distintos CHECK (porto_origem_id <> porto_destino_id)
);

CREATE TABLE IF NOT EXISTS viagens (
    id SERIAL PRIMARY KEY,
    embarcacao_id INTEGER NOT NULL REFERENCES embarcacoes(id) ON DELETE CASCADE,
    rota_id INTEGER NOT NULL REFERENCES rotas(id) ON DELETE RESTRICT,
    data_partida DATE NOT NULL,
    hora_partida TIME NOT NULL,
    hora_chegada_estimada TIME NOT NULL,
    preco_informativo NUMERIC(10, 2) NOT NULL CHECK (preco_informativo >= 0),
    vagas_totais INTEGER NOT NULL CHECK (vagas_totais > 0),
    vagas_disponiveis INTEGER NOT NULL CHECK (vagas_disponiveis >= 0 AND vagas_disponiveis <= vagas_totais),
    status VARCHAR(20) NOT NULL DEFAULT 'disponivel'
        CHECK (status IN ('disponivel', 'poucas_vagas', 'esgotado'))
);

CREATE TABLE IF NOT EXISTS comodidades (
    id SERIAL PRIMARY KEY,
    chave VARCHAR(60) NOT NULL UNIQUE,
    titulo VARCHAR(100) NOT NULL,
    categoria VARCHAR(60) NOT NULL DEFAULT 'bordo',
    icone VARCHAR(60) NOT NULL DEFAULT 'CheckCircle2'
);

CREATE TABLE IF NOT EXISTS embarcacao_comodidades (
    id SERIAL PRIMARY KEY,
    embarcacao_id INTEGER NOT NULL REFERENCES embarcacoes(id) ON DELETE CASCADE,
    comodidade_id INTEGER NOT NULL REFERENCES comodidades(id) ON DELETE CASCADE,
    detalhe VARCHAR(200) NOT NULL,
    disponivel BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_embarcacao_comodidade UNIQUE (embarcacao_id, comodidade_id)
);

CREATE TABLE IF NOT EXISTS viagens_salvas (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    viagem_id INTEGER NOT NULL REFERENCES viagens(id) ON DELETE CASCADE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_viagem_salva_usuario UNIQUE (usuario_id, viagem_id)
);

CREATE TABLE IF NOT EXISTS avaliacoes (
    id SERIAL PRIMARY KEY,
    embarcacao_id INTEGER NOT NULL REFERENCES embarcacoes(id) ON DELETE CASCADE,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nota SMALLINT NOT NULL CHECK (nota BETWEEN 1 AND 5),
    comentario TEXT NOT NULL DEFAULT '',
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS logs_auditoria (
    id SERIAL PRIMARY KEY,
    admin_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
    acao VARCHAR(80) NOT NULL,
    entidade VARCHAR(80) NOT NULL,
    entidade_id INTEGER NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Indices para performance de busca, filtros e joins principais
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_usuarios_email ON usuarios (email);
CREATE INDEX IF NOT EXISTS idx_portos_municipio ON portos (municipio_id);
CREATE INDEX IF NOT EXISTS idx_embarcacoes_usuario ON embarcacoes (usuario_id);
CREATE INDEX IF NOT EXISTS idx_embarcacoes_status ON embarcacoes (status_aprovacao);
CREATE INDEX IF NOT EXISTS idx_rotas_origem_destino ON rotas (porto_origem_id, porto_destino_id);
CREATE INDEX IF NOT EXISTS idx_viagens_embarcacao ON viagens (embarcacao_id);
CREATE INDEX IF NOT EXISTS idx_viagens_rota_data ON viagens (rota_id, data_partida, hora_partida);
CREATE INDEX IF NOT EXISTS idx_embarcacao_comodidades_emb ON embarcacao_comodidades (embarcacao_id);
CREATE INDEX IF NOT EXISTS idx_viagens_salvas_usuario ON viagens_salvas (usuario_id);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_embarcacao ON avaliacoes (embarcacao_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_logs_auditoria_admin ON logs_auditoria (admin_id, criado_em DESC);
