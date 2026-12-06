import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogOut, ShieldCheck, Ship, User, UserPlus } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import type { ToastMessage } from '../components/Toast';
import { api, getGoogleLoginUrl } from '../services/api';
import type { Usuario } from '../types/veleja';

interface LoginPageProps {
  usuario: Usuario | null;
  onAuthChange: (user: Usuario | null) => void;
  onNotify: (msg: Omit<ToastMessage, 'id'>) => void;
}

function getOAuthErrorMessage(oauthError: string | null): string | null {
  if (!oauthError) return null;
  if (oauthError === 'google_nao_configurado') {
    return 'Login com Google ainda não configurado no .env do servidor.';
  }
  if (oauthError === 'usuario_inativo') {
    return 'Esta conta está desativada. Entre em contato com o suporte.';
  }
  return 'Não foi possível concluir a autenticação com Google.';
}

export function LoginPage({ usuario, onAuthChange, onNotify }: LoginPageProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const oauthError = searchParams.get('erro');

  const [mode, setMode] = useState<'login' | 'cadastro'>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [perfil, setPerfil] = useState<'passageiro' | 'embarcacao'>('passageiro');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(() => getOAuthErrorMessage(oauthError));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res =
        mode === 'login'
          ? await api.login(email, senha)
          : await api.cadastro({ nome, email, senha, perfil });

      onAuthChange(res.usuario);
      onNotify({
        type: 'success',
        text:
          mode === 'login'
            ? `Bem-vindo(a), ${res.usuario.nome}!`
            : `Conta criada com sucesso!`,
      });
      if (res.usuario.perfil === 'admin') {
        navigate('/admin');
      } else if (res.usuario.perfil === 'embarcacao') {
        navigate('/operador');
      } else {
        navigate('/viagens');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha na autenticação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
      onAuthChange(null);
      onNotify({ type: 'info', text: 'Sessão encerrada.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao encerrar sessão.';
      onNotify({ type: 'error', text: msg });
    }
  }

  function fillDemo(demoEmail: string) {
    setMode('login');
    setEmail(demoEmail);
    setSenha('veleja123');
    setError(null);
  }

  return (
    <div className="min-h-[100dvh] pb-24 bg-[var(--color-sand)]">
      <AppHeader usuario={usuario} subtitle="Acesso à plataforma" />

      <main className="max-w-xl mx-auto px-4 pt-5 space-y-4">
        {usuario ? (
          <section className="bg-white rounded-2xl border border-[var(--color-border)] p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[var(--color-forest)] text-white flex items-center justify-center shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-[var(--color-text-primary)] truncate">
                  {usuario.nome}
                </h1>
                <p className="text-sm text-[var(--color-text-secondary)] truncate">
                  {usuario.email}
                </p>
                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--color-sand)] text-[var(--color-forest)]">
                  Perfil: {usuario.perfil}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {usuario.perfil === 'embarcacao' ? (
                <Link
                  to="/operador"
                  className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-3"
                >
                  <Ship className="w-4 h-4" />
                  <span>Painel do Operador</span>
                </Link>
              ) : null}

              {usuario.perfil === 'admin' ? (
                <Link
                  to="/admin"
                  className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-3"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Painel Admin</span>
                </Link>
              ) : null}

              <Link
                to="/minhas-viagens"
                className="touch-target inline-flex items-center justify-center rounded-xl border border-[var(--color-border)] bg-white text-[var(--color-text-primary)] text-sm font-semibold py-3"
              >
                Minhas viagens salvas
              </Link>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="touch-target w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--color-terracotta)] text-[var(--color-terracotta)] text-sm font-semibold py-3 hover:bg-[var(--color-terracotta)]/5"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair da conta</span>
            </button>
          </section>
        ) : (
          <>
            <section className="bg-white rounded-2xl border border-[var(--color-border)] overflow-hidden">
              <div className="grid grid-cols-2 border-b border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`touch-target py-3 text-sm font-semibold border-b-2 transition-colors ${
                    mode === 'login'
                      ? 'border-[var(--color-forest)] text-[var(--color-forest)]'
                      : 'border-transparent text-[var(--color-text-secondary)]'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('cadastro');
                    setError(null);
                  }}
                  className={`touch-target py-3 text-sm font-semibold border-b-2 transition-colors ${
                    mode === 'cadastro'
                      ? 'border-[var(--color-forest)] text-[var(--color-forest)]'
                      : 'border-transparent text-[var(--color-text-secondary)]'
                  }`}
                >
                  Criar conta
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-4">
                {error ? (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-[var(--color-terracotta)]/10 border border-[var(--color-terracotta)]/30 text-sm text-[var(--color-terracotta)] font-medium break-words"
                  >
                    {error}
                  </div>
                ) : null}

                {mode === 'cadastro' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                        Nome completo
                      </label>
                      <input
                        type="text"
                        required
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        placeholder="Seu nome"
                        className="w-full rounded-xl border border-[var(--color-border)] px-3.5 py-2.5 text-base"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                        Tipo de conta
                      </label>
                      <select
                        value={perfil}
                        onChange={(e) =>
                          setPerfil(e.target.value as 'passageiro' | 'embarcacao')
                        }
                        className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2.5 text-base"
                      >
                        <option value="passageiro">Passageiro</option>
                        <option value="embarcacao">Operador de Embarcação</option>
                      </select>
                    </div>
                  </>
                ) : null}

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com.br"
                    className="w-full rounded-xl border border-[var(--color-border)] px-3.5 py-2.5 text-base"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                    Senha
                  </label>
                  <input
                    type="password"
                    required
                    minLength={mode === 'cadastro' ? 6 : 1}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder={mode === 'cadastro' ? 'Mínimo 6 caracteres' : 'Sua senha'}
                    className="w-full rounded-xl border border-[var(--color-border)] px-3.5 py-2.5 text-base"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="touch-target w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-3"
                >
                  {mode === 'cadastro' ? <UserPlus className="w-4 h-4" /> : null}
                  <span>
                    {submitting
                      ? 'Processando...'
                      : mode === 'login'
                        ? 'Entrar com e-mail'
                        : 'Criar conta gratuita'}
                  </span>
                </button>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[var(--color-border)]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white px-3 text-[var(--color-text-secondary)]">ou</span>
                  </div>
                </div>

                <a
                  href={getGoogleLoginUrl()}
                  className="touch-target w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-white text-[var(--color-text-primary)] text-sm font-semibold py-3 hover:bg-[var(--color-sand)]"
                >
                  <span>Continuar com Google</span>
                </a>
              </form>
            </section>

            <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
                Contas de teste (senha: veleja123)
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Passageiro', email: 'passageiro@veleja.com.br' },
                  { label: 'Operador', email: 'operador@veleja.com.br' },
                  { label: 'Admin', email: 'admin@veleja.com.br' },
                ].map((demo) => (
                  <button
                    key={demo.email}
                    type="button"
                    onClick={() => fillDemo(demo.email)}
                    className="touch-target px-3 py-2 rounded-xl bg-[var(--color-sand)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {demo.label}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
