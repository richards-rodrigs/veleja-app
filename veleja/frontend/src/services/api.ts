import type {
  AdminEmbarcacao,
  AdminResumo,
  EmbarcacaoDetalhe,
  EmbarcacaoPendente,
  LogAuditoria,
  Municipio,
  OperadorEmbarcacao,
  Porto,
  Rota,
  Usuario,
  Viagem,
} from '../types/veleja';

const ENV_API = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';
const API_ORIGIN = ENV_API ? ENV_API.replace(/\/$/, '') : '';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function resolveMediaUrl(path: string | null | undefined): string {
  if (!path) {
    return '/uploads/embarcacoes/estrela-do-mar.svg';
  }
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  return API_ORIGIN ? `${API_ORIGIN}${path}` : path;
}

export function getGoogleLoginUrl(): string {
  return `${API_ORIGIN}/api/v1/auth/google`;
}

function extractErrorDetail(payload: unknown, status: number): string {
  if (typeof payload === 'object' && payload !== null && 'detail' in payload) {
    const detail = (payload as { detail: unknown }).detail;
    if (typeof detail === 'string') {
      return detail;
    }
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) =>
          typeof item === 'object' && item !== null && 'msg' in item
            ? String((item as { msg: unknown }).msg)
            : String(item),
        )
        .filter(Boolean);
      if (messages.length > 0) {
        return messages.join('; ');
      }
    }
  }
  return `Erro na requisição (${status})`;
}

async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_ORIGIN}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(extractErrorDetail(payload, response.status), response.status);
  }

  return payload as T;
}

export const api = {
  // Viagens e Embarcacoes publicas
  listarViagens(destino?: string): Promise<Viagem[]> {
    const params = new URLSearchParams();
    if (destino && destino.trim()) {
      params.set('destino', destino.trim());
    }
    const qs = params.toString();
    return requestJson<Viagem[]>(`/api/v1/viagens${qs ? `?${qs}` : ''}`);
  },

  listarEmbarcacoes(destino?: string): Promise<Array<{
    id: number;
    nome: string;
    tipo: string;
    capacidade: number;
    nome_piloto: string;
    foto_url: string | null;
    descricao: string;
    destaque: boolean;
    nota_media: number;
    total_avaliacoes: number;
    total_viagens: number;
    menor_preco: number;
  }>> {
    const params = new URLSearchParams();
    if (destino && destino.trim()) {
      params.set('destino', destino.trim());
    }
    const qs = params.toString();
    return requestJson(`/api/v1/embarcacoes${qs ? `?${qs}` : ''}`);
  },

  obterEmbarcacao(id: number): Promise<EmbarcacaoDetalhe> {
    return requestJson<EmbarcacaoDetalhe>(`/api/v1/embarcacoes/${id}`);
  },

  listarRotas(): Promise<Rota[]> {
    return requestJson<Rota[]>('/api/v1/rotas');
  },

  // Autenticacao
  me(): Promise<{ usuario: Usuario }> {
    return requestJson<{ usuario: Usuario }>('/api/v1/auth/me');
  },

  login(email: string, senha: string): Promise<{ usuario: Usuario }> {
    return requestJson<{ usuario: Usuario }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, senha }),
    });
  },

  cadastro(data: {
    nome: string;
    email: string;
    senha: string;
    perfil: 'passageiro' | 'embarcacao';
  }): Promise<{ usuario: Usuario }> {
    return requestJson<{ usuario: Usuario }>('/api/v1/auth/cadastro', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  logout(): Promise<{ mensagem: string }> {
    return requestJson<{ mensagem: string }>('/api/v1/auth/logout', {
      method: 'POST',
    });
  },

  // Minhas viagens salvas
  listarMinhasViagens(): Promise<Viagem[]> {
    return requestJson<Viagem[]>('/api/v1/minhas-viagens');
  },

  salvarViagem(viagemId: number): Promise<{ mensagem: string; viagem_id: number }> {
    return requestJson<{ mensagem: string; viagem_id: number }>(
      `/api/v1/minhas-viagens/${viagemId}`,
      { method: 'POST' },
    );
  },

  removerViagemSalva(viagemId: number): Promise<{ mensagem: string; viagem_id: number }> {
    return requestJson<{ mensagem: string; viagem_id: number }>(
      `/api/v1/minhas-viagens/${viagemId}`,
      { method: 'DELETE' },
    );
  },

  // Portal do operador
  listarEmbarcacoesOperador(): Promise<OperadorEmbarcacao[]> {
    return requestJson<OperadorEmbarcacao[]>('/api/v1/operador/embarcacoes');
  },

  criarEmbarcacaoOperador(formData: FormData): Promise<{ embarcacao: OperadorEmbarcacao }> {
    return requestJson<{ embarcacao: OperadorEmbarcacao }>('/api/v1/operador/embarcacoes', {
      method: 'POST',
      body: formData,
    });
  },

  atualizarEmbarcacaoOperador(
    id: number,
    formData: FormData,
  ): Promise<{ embarcacao: OperadorEmbarcacao }> {
    return requestJson<{ embarcacao: OperadorEmbarcacao }>(
      `/api/v1/operador/embarcacoes/${id}`,
      {
        method: 'PUT',
        body: formData,
      },
    );
  },

  criarViagemOperador(payload: {
    embarcacao_id: number;
    rota_id: number;
    data_partida: string;
    hora_partida: string;
    hora_chegada_estimada: string;
    preco_informativo: number;
    vagas_totais: number;
    vagas_disponiveis?: number;
  }): Promise<{ viagem: unknown }> {
    return requestJson<{ viagem: unknown }>('/api/v1/operador/viagens', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Admin
  obterResumoAdmin(): Promise<AdminResumo> {
    return requestJson<AdminResumo>('/api/v1/admin/resumo');
  },

  listarEmbarcacoesAdmin(status?: string): Promise<{
    embarcacoes: AdminEmbarcacao[];
    counts: Record<string, number>;
    logs: LogAuditoria[];
  }> {
    const qs = status && status !== 'todas' ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson(`/api/v1/admin/embarcacoes${qs}`);
  },

  listarPendentesAdmin(): Promise<{ pendentes: EmbarcacaoPendente[]; logs: LogAuditoria[] }> {
    return requestJson<{ pendentes: EmbarcacaoPendente[]; logs: LogAuditoria[] }>(
      '/api/v1/admin/pendentes',
    );
  },

  aprovarEmbarcacao(id: number): Promise<{ mensagem: string }> {
    return requestJson<{ mensagem: string }>(`/api/v1/admin/embarcacoes/${id}/aprovar`, {
      method: 'POST',
    });
  },

  reprovarEmbarcacao(id: number): Promise<{ mensagem: string }> {
    return requestJson<{ mensagem: string }>(`/api/v1/admin/embarcacoes/${id}/reprovar`, {
      method: 'POST',
    });
  },

  atualizarEmbarcacaoAdmin(
    id: number,
    payload: FormData | Record<string, unknown>,
  ): Promise<{ embarcacao: AdminEmbarcacao }> {
    return requestJson<{ embarcacao: AdminEmbarcacao }>(`/api/v1/admin/embarcacoes/${id}`, {
      method: 'PUT',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    });
  },

  criarViagemAdmin(payload: {
    embarcacao_id: number;
    rota_id: number;
    data_partida: string;
    hora_partida: string;
    hora_chegada_estimada: string;
    preco_informativo: number;
    vagas_totais: number;
    vagas_disponiveis?: number;
  }): Promise<{ viagem: unknown }> {
    return requestJson<{ viagem: unknown }>('/api/v1/admin/viagens', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listarMunicipiosAdmin(): Promise<Municipio[]> {
    return requestJson<Municipio[]>('/api/v1/admin/municipios');
  },

  criarMunicipioAdmin(payload: Omit<Municipio, 'id'>): Promise<{ municipio: Municipio }> {
    return requestJson<{ municipio: Municipio }>('/api/v1/admin/municipios', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  atualizarMunicipioAdmin(
    id: number,
    payload: Omit<Municipio, 'id'>,
  ): Promise<{ municipio: Municipio }> {
    return requestJson<{ municipio: Municipio }>(`/api/v1/admin/municipios/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listarPortosAdmin(municipioId?: number): Promise<Porto[]> {
    const qs = municipioId ? `?municipio_id=${municipioId}` : '';
    return requestJson<Porto[]>(`/api/v1/admin/portos${qs}`);
  },

  criarPortoAdmin(payload: Omit<Porto, 'id' | 'municipio_nome' | 'municipio_uf'>): Promise<{ porto: Porto }> {
    return requestJson<{ porto: Porto }>('/api/v1/admin/portos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  atualizarPortoAdmin(
    id: number,
    payload: Omit<Porto, 'id' | 'municipio_nome' | 'municipio_uf'>,
  ): Promise<{ porto: Porto }> {
    return requestJson<{ porto: Porto }>(`/api/v1/admin/portos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  vincularEmbarcacaoPorto(portoId: number, embarcacaoId: number): Promise<{ mensagem: string }> {
    return requestJson<{ mensagem: string }>(`/api/v1/admin/portos/${portoId}/embarcacoes`, {
      method: 'POST',
      body: JSON.stringify({ embarcacao_id: embarcacaoId }),
    });
  },

  desvincularEmbarcacaoPorto(portoId: number, embarcacaoId: number): Promise<{ mensagem: string }> {
    return requestJson<{ mensagem: string }>(
      `/api/v1/admin/portos/${portoId}/embarcacoes/${embarcacaoId}`,
      { method: 'DELETE' },
    );
  },

  criarRotaAdmin(payload: {
    porto_origem_id: number;
    porto_destino_id: number;
    duracao_min: number;
    ativa: boolean;
  }): Promise<{ rota: Rota & { ativa: boolean }; mensagem: string }> {
    return requestJson('/api/v1/admin/rotas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  atualizarRotaAdmin(
    id: number,
    payload: {
      porto_origem_id: number;
      porto_destino_id: number;
      duracao_min: number;
      ativa: boolean;
    },
  ): Promise<{ rota: Rota & { ativa: boolean }; mensagem: string }> {
    return requestJson(`/api/v1/admin/rotas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
