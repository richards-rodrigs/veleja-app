-- ============================================================================
-- Plataforma Fluvial Veleja - Dados Iniciais (Seed)
-- Senha padrao dos usuarios de teste: veleja123
-- Hash bcrypt valido ($2b$12$) gerado para 'veleja123'
-- ============================================================================

TRUNCATE TABLE
    logs_auditoria,
    avaliacoes,
    viagens_salvas,
    embarcacao_comodidades,
    comodidades,
    viagens,
    rotas,
    embarcacoes,
    portos,
    municipios,
    usuarios
RESTART IDENTITY CASCADE;

-- 1. Usuarios de teste
-- Hash placeholder sera validado/atualizado via script Python com passlib se necessario
INSERT INTO usuarios (nome, email, senha_hash, perfil, ativo) VALUES
('Administrador Veleja', 'admin@veleja.com.br', '$2b$12$eIq/GhegrfrnNT3Wk6xngur0NMGYyMfjdHZcVUeGLhwqiQ3NJykKa', 'admin', TRUE),
('Operador Ribeirinho', 'operador@veleja.com.br', '$2b$12$eIq/GhegrfrnNT3Wk6xngur0NMGYyMfjdHZcVUeGLhwqiQ3NJykKa', 'embarcacao', TRUE),
('Maria Clara Passageira', 'passageiro@veleja.com.br', '$2b$12$eIq/GhegrfrnNT3Wk6xngur0NMGYyMfjdHZcVUeGLhwqiQ3NJykKa', 'passageiro', TRUE),
('Carlos Eduardo', 'carlos.ribeiro@veleja.com.br', '$2b$12$eIq/GhegrfrnNT3Wk6xngur0NMGYyMfjdHZcVUeGLhwqiQ3NJykKa', 'passageiro', TRUE),
('Ana Paula Silva', 'ana.silva@veleja.com.br', '$2b$12$eIq/GhegrfrnNT3Wk6xngur0NMGYyMfjdHZcVUeGLhwqiQ3NJykKa', 'passageiro', TRUE);

-- 2. Municipios do Para
INSERT INTO municipios (nome, uf, bandeira_url) VALUES
('Belém', 'PA', NULL),
('Barcarena', 'PA', NULL),
('Soure', 'PA', NULL),
('Salvaterra', 'PA', NULL),
('Camará', 'PA', NULL);

-- 3. Portos reais
INSERT INTO portos (municipio_id, nome, endereco, mapa_url, ativo) VALUES
(1, 'Terminal Hidroviário de Belém', 'Av. Marechal Hermes, s/n - Reduto, Belém - PA', 'https://maps.google.com/?q=Terminal+Hidroviario+de+Belem', TRUE),
(2, 'Porto da Arapari', 'Rodovia PA-151, Arapari - Barcarena - PA', 'https://maps.google.com/?q=Porto+da+Arapari+Barcarena', TRUE),
(2, 'Porto de Barcarena', 'Orla de São Francisco - Barcarena - PA', 'https://maps.google.com/?q=Porto+de+Barcarena+PA', TRUE),
(3, 'Porto de Soure', 'Travessa Primeira, Orla - Soure - PA', 'https://maps.google.com/?q=Porto+de+Soure+Marajo', TRUE),
(4, 'Porto de Salvaterra', 'Av. Beira Mar, s/n - Salvaterra - PA', 'https://maps.google.com/?q=Porto+de+Salvaterra+PA', TRUE),
(5, 'Porto de Camará', 'Vila do Camará - Salvaterra - PA', 'https://maps.google.com/?q=Porto+de+Camara+PA', TRUE);

-- 4. Embarcacoes (3 aprovadas + 1 pendente para moderacao no /admin)
INSERT INTO embarcacoes (
    usuario_id, nome, tipo, capacidade, nome_piloto, foto_url, descricao,
    tem_wifi, aceita_cartao_passagem, aceita_cartao_lanchonete, serve_janta,
    tem_coletes, tem_banheiro, tem_camarote, status_aprovacao
) VALUES
(
    2,
    'Estrela do Mar',
    'Lancha rápida',
    60,
    'Comandante Raimundo Nonato',
    '/uploads/embarcacoes/estrela-do-mar.svg',
    'Lancha rápida climatizada com travessias diárias entre Belém e Barcarena. Estrutura moderna, embarque ágil e equipe treinada para navegação segura na Baía do Guajará.',
    TRUE, TRUE, TRUE, FALSE, TRUE, TRUE, TRUE, 'aprovada'
),
(
    2,
    'Navio Amazônia Azul',
    'Barco regional',
    180,
    'Comandante Sebastião Farias',
    '/uploads/embarcacoes/amazonia-azul.svg',
    'Embarcação regional espaçosa com área de redes, camarotes climatizados e serviço completo de refeições para a travessia rumo ao Arquipélago do Marajó.',
    TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, 'aprovada'
),
(
    2,
    'Expresso Marajó',
    'Lancha rápida',
    72,
    'Comandante Joana D''Arc',
    '/uploads/embarcacoes/expresso-marajo.svg',
    'Lancha expressa de alta velocidade ligando Belém a Camará e Salvaterra com poltronas ergonômicas e lanchonete a bordo.',
    FALSE, TRUE, FALSE, FALSE, TRUE, TRUE, FALSE, 'aprovada'
),
(
    2,
    'Barco Rio Guamá',
    'Barco regional',
    120,
    'Comandante Antônio Marcos',
    '/uploads/embarcacoes/rio-guama.svg',
    'Nova embarcação regional aguardando vistoria documental para operar travessias pelo Porto da Arapari.',
    FALSE, FALSE, TRUE, TRUE, TRUE, TRUE, FALSE, 'pendente'
);

-- 5. Rotas
INSERT INTO rotas (porto_origem_id, porto_destino_id, duracao_min, ativa) VALUES
(1, 3, 45, TRUE),   -- 1: Terminal Hidrov. de Belem -> Porto de Barcarena (45 min)
(1, 2, 50, TRUE),   -- 2: Terminal Hidrov. de Belem -> Porto da Arapari (50 min)
(1, 4, 180, TRUE),  -- 3: Terminal Hidrov. de Belem -> Porto de Soure (180 min)
(1, 6, 110, TRUE),  -- 4: Terminal Hidrov. de Belem -> Porto de Camara (110 min)
(1, 5, 130, TRUE);  -- 5: Terminal Hidrov. de Belem -> Porto de Salvaterra (130 min)

-- 6. Viagens
INSERT INTO viagens (
    embarcacao_id, rota_id, data_partida, hora_partida, hora_chegada_estimada,
    preco_informativo, vagas_totais, vagas_disponiveis, status
) VALUES
(1, 1, CURRENT_DATE, '08:30:00', '09:15:00', 25.00, 60, 6, 'poucas_vagas'),
(1, 1, CURRENT_DATE, '15:30:00', '16:15:00', 25.00, 60, 34, 'disponivel'),
(2, 3, CURRENT_DATE, '06:30:00', '09:30:00', 48.00, 180, 92, 'disponivel'),
(3, 4, CURRENT_DATE, '10:00:00', '11:50:00', 55.00, 72, 18, 'disponivel'),
(3, 5, CURRENT_DATE + INTERVAL '1 day', '07:00:00', '09:10:00', 58.00, 72, 40, 'disponivel'),
(4, 2, CURRENT_DATE, '11:00:00', '11:50:00', 22.00, 120, 85, 'disponivel');

-- 7. Catalogo de Comodidades
INSERT INTO comodidades (chave, titulo, categoria, icone) VALUES
('camarote', 'Camarote', 'conforto', 'Armchair'),
('banheiro', 'Banheiro', 'infraestrutura', 'Bath'),
('lanchonete', 'Lanchonete', 'alimentacao', 'Coffee'),
('wifi', 'Wi-Fi', 'conectividade', 'Wifi'),
('coletes', 'Coletes', 'seguranca', 'LifeBuoy'),
('janta', 'Refeição noturna', 'alimentacao', 'Utensils');

-- 8. Comodidades por Embarcacao
-- Estrela do Mar (O que esperar a bordo)
INSERT INTO embarcacao_comodidades (embarcacao_id, comodidade_id, detalhe, disponivel) VALUES
(1, 1, 'Assentos reclináveis', TRUE),
(1, 2, '2 banheiros, um acessível', TRUE),
(1, 3, 'Lanche e café a bordo', TRUE),
(1, 4, 'Disponível', TRUE),
(1, 5, 'Para todos os passageiros', TRUE),
-- Navio Amazonia Azul
(2, 1, 'Camarotes privados e redário', TRUE),
(2, 2, '4 banheiros higienizados', TRUE),
(2, 3, 'Lanchonete e restaurante', TRUE),
(2, 4, 'Disponível nas áreas comuns', TRUE),
(2, 5, 'Para todos os passageiros', TRUE),
(2, 6, 'Jantar regional servido a bordo', TRUE),
-- Expresso Marajo
(3, 1, 'Poltronas executivas', TRUE),
(3, 2, '2 banheiros climatizados', TRUE),
(3, 3, 'Café e lanches rápidos', TRUE),
(3, 5, 'Para todos os passageiros', TRUE);

-- 9. Avaliacoes (Estrela do Mar com exatamente 127 avaliacoes e media 4.8: 102x5 + 25x4 = 610/127 = 4.803 -> 4.8)
INSERT INTO avaliacoes (embarcacao_id, usuario_id, nota, comentario, criado_em) VALUES
(1, 3, 5, 'Viagem tranquila e pontual. Banheiro limpo.', NOW() - INTERVAL '1 day'),
(1, 4, 5, 'Lancha muito rápida até Barcarena, embarque super organizado no Terminal Hidroviário de Belém.', NOW() - INTERVAL '3 days'),
(1, 5, 5, 'Atendimento atencioso da tripulação e café quentinho na lanchonete.', NOW() - INTERVAL '5 days');

INSERT INTO avaliacoes (embarcacao_id, usuario_id, nota, comentario, criado_em)
SELECT
    1,
    CASE WHEN gs % 3 = 0 THEN 3 WHEN gs % 3 = 1 THEN 4 ELSE 5 END,
    CASE WHEN gs <= 99 THEN 5 ELSE 4 END,
    CASE
        WHEN gs % 4 = 0 THEN 'Travessia rápida e confortável na Baía do Guajará.'
        WHEN gs % 4 = 1 THEN 'Horário cumprido à risca, recomendo chegar 20 minutos antes.'
        WHEN gs % 4 = 2 THEN 'Assentos confortáveis e boa climatização durante todo o trajeto.'
        ELSE 'Ótima opção para ir e voltar de Barcarena no mesmo dia.'
    END,
    NOW() - (gs + 6) * INTERVAL '1 day'
FROM generate_series(1, 124) AS gs;

-- Avaliacoes para as outras embarcacoes aprovadas
INSERT INTO avaliacoes (embarcacao_id, usuario_id, nota, comentario, criado_em) VALUES
(2, 3, 5, 'Excelente estrutura para viagens longas até Soure, jantar muito bom.', NOW() - INTERVAL '2 days'),
(2, 4, 4, 'Espaçoso e seguro, viagem muito agradável pelo Marajó.', NOW() - INTERVAL '6 days'),
(3, 5, 5, 'Chegamos no Porto de Camará antes do previsto. Muito ágil!', NOW() - INTERVAL '4 days');

-- 10. Viagens salvas iniciais do passageiro de teste
INSERT INTO viagens_salvas (usuario_id, viagem_id) VALUES
(3, 1);

-- 11. Log inicial de auditoria
INSERT INTO logs_auditoria (admin_id, acao, entidade, entidade_id) VALUES
(1, 'aprovar_embarcacao', 'embarcacao', 1),
(1, 'aprovar_embarcacao', 'embarcacao', 2),
(1, 'aprovar_embarcacao', 'embarcacao', 3);
