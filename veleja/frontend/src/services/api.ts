import type {
  EmbarcacaoDetalhe,
  EmbarcacaoPendente,
  LogAuditoria,
  OperadorEmbarcacao,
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
};
