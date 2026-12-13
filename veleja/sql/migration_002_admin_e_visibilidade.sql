-- ============================================================================
-- Migration 002 - Gestao administrativa (municipios/portos) + moderacao
-- Segura para reexecucao (idempotente). NAO apaga dados existentes.
-- ============================================================================

-- 1. Municipios: regiao, descricao, capa, coordenadas e status ativo
ALTER TABLE municipios ADD COLUMN IF NOT EXISTS regiao VARCHAR(80) NOT NULL DEFAULT '';
ALTER TABLE municipios ADD COLUMN IF NOT EXISTS descricao TEXT NOT NULL DEFAULT '';
ALTER TABLE municipios ADD COLUMN IF NOT EXISTS imagem_url VARCHAR(500);
ALTER TABLE municipios ADD COLUMN IF NOT EXISTS latitude NUMERIC(9,6);
ALTER TABLE municipios ADD COLUMN IF NOT EXISTS longitude NUMERIC(9,6);
ALTER TABLE municipios ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Portos: ponto de embarque, observacoes de estrutura e mapa
ALTER TABLE portos ADD COLUMN IF NOT EXISTS ponto_embarque VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE portos ADD COLUMN IF NOT EXISTS observacoes TEXT NOT NULL DEFAULT '';
ALTER TABLE portos ADD COLUMN IF NOT EXISTS mapa_url VARCHAR(500);

-- 3. Embarcacoes: motivo de moderacao + destaque publico
ALTER TABLE embarcacoes ADD COLUMN IF NOT EXISTS motivo_moderacao TEXT NOT NULL DEFAULT '';
ALTER TABLE embarcacoes ADD COLUMN IF NOT EXISTS destaque BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Viagens: permite suspender/rascunho sem apagar historico
ALTER TABLE viagens ADD COLUMN IF NOT EXISTS ativa BOOLEAN NOT NULL DEFAULT TRUE;

-- 5. Indices de apoio para filtros de moderacao/visibilidade
CREATE INDEX IF NOT EXISTS idx_viagens_ativa_data ON viagens (ativa, data_partida);
CREATE INDEX IF NOT EXISTS idx_embarcacoes_status_destaque ON embarcacoes (status_aprovacao, destaque);

-- 6. Regiões padrão para os municípios existentes
UPDATE municipios SET regiao = 'Metropolitana' WHERE nome IN ('Belém', 'Barcarena') AND regiao = '';
UPDATE municipios SET regiao = 'Marajó' WHERE nome IN ('Soure', 'Salvaterra', 'Camará') AND regiao = '';

-- 7. Pré-cadastra portos reais exigidos pelo produto (idempotente via nome+municipio)
INSERT INTO portos (municipio_id, nome, endereco, ativo, ponto_embarque, observacoes)
SELECT m.id, v.nome, v.endereco, TRUE, v.ponto_embarque, v.observacoes
FROM (VALUES
    ('Belém', 'Porto do Arapari', 'Av. Visconde de Souza Franco - Belém - PA', 'Píer principal', 'Cobertura parcial e bilheteria no local.'),
    ('Belém', 'Terminal de Icoaraci', 'Rodovia Arthur Bernardes - Icoaraci, Belém - PA', 'Embarque pela rampa 1', 'Terminal com cobertura, acessibilidade e bilheteria.'),
    ('Barcarena', 'Terminal de São Francisco', 'Orla de São Francisco - Barcarena - PA', 'Trapiche de São Francisco', 'Cobertura, acessibilidade e bilheteria 24h.')
) AS v(municipio_nome, nome, endereco, ponto_embarque, observacoes)
JOIN municipios m ON m.nome = v.municipio_nome
WHERE NOT EXISTS (
    SELECT 1 FROM portos p WHERE p.nome = v.nome AND p.municipio_id = m.id
);
