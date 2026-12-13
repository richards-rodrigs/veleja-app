export type UserRole = 'passageiro' | 'embarcacao' | 'admin';

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  perfil: UserRole;
  ativo: boolean;
}

export type TripStatus = 'disponivel' | 'poucas_vagas' | 'esgotado';
export type ApprovalStatus = 'pendente' | 'aprovada' | 'reprovada';

export interface Viagem {
  id: number;
  embarcacao_id: number;
  embarcacao_nome: string;
  embarcacao_tipo: string;
  foto_url: string | null;
  origem_municipio: string;
  origem_uf: string;
  origem_porto: string;
  origem_mapa_url: string | null;
  destino_municipio: string;
  destino_uf: string;
  destino_porto: string;
  destino_mapa_url: string | null;
  data_partida: string;
  hora_partida: string;
  hora_chegada_estimada: string;
  duracao_min: number;
  preco_informativo: number;
  vagas_totais: number;
  vagas_disponiveis: number;
  status: TripStatus;
  nota_media: number;
  total_avaliacoes: number;
  salva: boolean;
}

export interface ComodidadeEmbarcacao {
  id: number;
  chave: string;
  titulo: string;
  categoria: string;
  icone: string;
  detalhe: string;
  disponivel: boolean;
}

export interface Avaliacao {
  id: number;
  nota: number;
  comentario: string;
  autor_nome: string;
  criado_em: string;
}

export interface EmbarcacaoDetalhe {
  id: number;
  nome: string;
  tipo: string;
  capacidade: number;
  nome_piloto: string;
  foto_url: string | null;
  descricao: string;
  tem_wifi: boolean;
  aceita_cartao_passagem: boolean;
  aceita_cartao_lanchonete: boolean;
  serve_janta: boolean;
  tem_coletes: boolean;
  tem_banheiro: boolean;
  tem_camarote: boolean;
  status_aprovacao: ApprovalStatus;
  nota_media: number;
  total_avaliacoes: number;
  menor_preco: number;
  comodidades: ComodidadeEmbarcacao[];
  avaliacoes: Avaliacao[];
  viagens: Viagem[];
}

export interface Rota {
  id: number;
  duracao_min: number;
  porto_origem: string;
  municipio_origem: string;
  porto_destino: string;
  municipio_destino: string;
}

export interface OperadorViagemResumo {
  id: number;
  rota_id: number;
  data_partida: string;
  hora_partida: string;
  hora_chegada_estimada: string;
  preco_informativo: number;
  vagas_totais: number;
  vagas_disponiveis: number;
  status: TripStatus;
  origem_municipio: string;
  destino_municipio: string;
}

export interface OperadorEmbarcacao {
  id: number;
  usuario_id: number;
  nome: string;
  tipo: string;
  capacidade: number;
  nome_piloto: string;
  foto_url: string | null;
  descricao: string;
  tem_wifi: boolean;
  aceita_cartao_passagem: boolean;
  aceita_cartao_lanchonete: boolean;
  serve_janta: boolean;
  tem_coletes: boolean;
  tem_banheiro: boolean;
  tem_camarote: boolean;
  status_aprovacao: ApprovalStatus;
  nota_media: number;
  total_avaliacoes: number;
  criado_em: string;
  viagens: OperadorViagemResumo[];
}

export interface EmbarcacaoPendente extends Omit<OperadorEmbarcacao, 'nota_media' | 'total_avaliacoes' | 'viagens'> {
  operador_nome: string;
  operador_email: string;
}

export interface LogAuditoria {
  id: number;
  acao: string;
  entidade: string;
  entidade_id: number;
  criado_em: string;
  admin_nome: string;
}

export interface AdminOperadorResumo {
  id: number;
  nome: string;
  email: string;
  ativo: boolean;
  total_embarcacoes: number;
}

export interface AdminViagemResumo {
  id: number;
  embarcacao_id: number;
  embarcacao_nome: string;
  origem_municipio: string;
  destino_municipio: string;
  data_partida: string;
  hora_partida: string;
  hora_chegada_estimada: string;
  preco_informativo: number;
  vagas_disponiveis: number;
  vagas_totais: number;
  status: TripStatus;
}

export interface AdminResumo {
  totais: {
    operadores: number;
    embarcacoes_aprovadas: number;
    embarcacoes_pendentes: number;
    rotas_ativas: number;
    viagens_ativas: number;
  };
  operadores: AdminOperadorResumo[];
  rotas: (Rota & { ativa: boolean })[];
  viagens?: AdminViagemResumo[];
}

export interface AdminEmbarcacao extends Omit<OperadorEmbarcacao, 'viagens'> {
  operador_nome: string;
  operador_email: string;
  total_viagens: number;
  motivo_moderacao?: string;
  destaque?: boolean;
}

export interface Municipio {
  id: number;
  nome: string;
  uf: string;
  regiao_integracao: string;
  descricao: string;
  latitude: number | null;
  longitude: number | null;
  imagem_url: string | null;
  ativo: boolean;
}

export interface PortoEmbarcacaoResumo {
  id: number;
  nome: string;
  tipo: string;
  capacidade: number;
  status_aprovacao: ApprovalStatus;
  operador_nome: string;
}

export interface Porto {
  id: number;
  municipio_id: number;
  municipio_nome?: string;
  municipio_uf?: string;
  nome: string;
  endereco: string;
  ponto_embarque: string;
  observacoes_estrutura: string;
  mapa_url: string | null;
  tem_cobertura: boolean;
  tem_acessibilidade: boolean;
  tem_bilheteria: boolean;
  ativo: boolean;
  total_embarcacoes?: number;
  embarcacoes?: PortoEmbarcacaoResumo[];
}
