import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardList, ShieldCheck, X } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import type { ToastMessage } from '../components/Toast';
import { api, resolveMediaUrl } from '../services/api';
import type { EmbarcacaoPendente, LogAuditoria, Usuario } from '../types/veleja';

interface AdminDashboardPageProps {
  usuario: Usuario | null;
  onNotify: (msg: Omit<ToastMessage, 'id'>) => void;
}

export function AdminDashboardPage({ usuario, onNotify }: AdminDashboardPageProps) {
  const [pendentes, setPendentes] = useState<EmbarcacaoPendente[]>([]);
  const [logs, setLogs] = useState<LogAuditoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = usuario?.perfil === 'admin';

  async function loadPending() {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.listarPendentesAdmin();
      setPendentes(data.pendentes);
      setLogs(data.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar moderação.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  async function handleAction(item: EmbarcacaoPendente, action: 'aprovar' | 'reprovar') {
    setProcessingId(item.id);
    setFeedback(null);
    setError(null);
    try {
      const res =
        action === 'aprovar'
          ? await api.aprovarEmbarcacao(item.id)
          : await api.reprovarEmbarcacao(item.id);
      const msg =
        action === 'aprovar'
          ? `${item.nome} aprovada e liberada para a listagem pública.`
          : `${item.nome} reprovada na moderação.`;
      setFeedback(res.mensagem || msg);
      onNotify({
        type: action === 'aprovar' ? 'success' : 'info',
        text: msg,
        actionLabel: action === 'aprovar' ? 'Ver /viagens' : undefined,
        actionTo: action === 'aprovar' ? '/viagens' : undefined,
      });
      await loadPending();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro na moderação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setProcessingId(null);
    }
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[100dvh] pb-24 bg-[var(--color-sand)]">
        <AppHeader usuario={usuario} subtitle="Moderação Administrativa" />
        <main className="max-w-xl mx-auto px-4 pt-6">
          <div className="bg-white rounded-2xl border border-[var(--color-border)] p-6 text-center space-y-3">
            <ShieldCheck className="w-10 h-10 text-[var(--color-forest)] mx-auto" />
            <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
              Acesso restrito a administradores
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Entre com uma conta administrativa (ex.: admin@veleja.com.br) para aprovar ou
              reprovar embarcações.
            </p>
            <Link
              to="/login"
              className="touch-target inline-flex items-center justify-center rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold px-5 py-2.5"
            >
              Ir para login
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] pb-24 bg-[var(--color-sand)]">
      <AppHeader usuario={usuario} subtitle="Painel Administrativo" />

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-5">
        {feedback ? (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-[var(--color-forest)] text-white text-sm font-medium break-words"
          >
            {feedback}
          </div>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-[var(--color-terracotta)] text-white text-sm font-medium break-words"
          >
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
            Embarcações pendentes
          </h1>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white border border-[var(--color-border)] shrink-0">
            {pendentes.length} pendente{pendentes.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div className="h-44 rounded-2xl bg-white border border-[var(--color-border)] animate-pulse" />
        ) : pendentes.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white border border-[var(--color-border)] text-center text-sm text-[var(--color-text-secondary)]">
            Nenhuma embarcação aguardando moderação no momento.
          </div>
        ) : (
          <div className="space-y-3">
            {pendentes.map((item) => (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
              >
                <div className="flex gap-3 items-start">
                  <img
                    src={resolveMediaUrl(item.foto_url)}
                    alt={item.nome}
                    className="w-20 h-20 rounded-xl object-cover shrink-0 bg-[var(--color-sand)]"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-[var(--color-text-primary)] leading-snug break-words">
                      {item.nome}
                    </h2>
                    <p className="text-xs text-[var(--color-text-secondary)] break-words">
                      {item.tipo} • Capacidade: {item.capacidade} • Piloto: {item.nome_piloto}
                    </p>
                    <p className="text-xs text-[var(--color-water)] mt-1 break-all">
                      Operador: {item.operador_nome} ({item.operador_email})
                    </p>
                  </div>
                </div>

                {item.descricao ? (
                  <p className="text-sm text-[var(--color-text-primary)] break-words">
                    {item.descricao}
                  </p>
                ) : null}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => handleAction(item, 'aprovar')}
                    className="touch-target inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-2.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Aprovar</span>
                  </button>
                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => handleAction(item, 'reprovar')}
                    className="touch-target inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-terracotta)] text-white text-sm font-semibold py-2.5"
                  >
                    <X className="w-4 h-4" />
                    <span>Reprovar</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[var(--color-forest)] shrink-0" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Logs de auditoria recentes
            </h2>
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-[var(--color-text-secondary)]">Sem registros recentes.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {logs.map((log) => (
                <li
                  key={log.id}
                  className="flex items-center justify-between gap-2 py-2 border-b last:border-b-0 border-[var(--color-border)]"
                >
                  <span className="font-medium text-[var(--color-text-primary)] min-w-0 break-words">
                    {log.admin_nome}: <strong>{log.acao}</strong> ({log.entidade} #{log.entidade_id})
                  </span>
                  <span className="text-[var(--color-text-secondary)] shrink-0">
                    {new Date(log.criado_em).toLocaleDateString('pt-BR')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
