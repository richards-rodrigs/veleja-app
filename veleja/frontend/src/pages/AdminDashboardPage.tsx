import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Anchor,
  Building2,
  CalendarPlus,
  Check,
  ClipboardList,
  Edit3,
  LayoutDashboard,
  MapPin,
  PlusCircle,
  Route,
  ShieldCheck,
  Ship,
  Users,
  X,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import type { ToastMessage } from '../components/Toast';
import { api, resolveMediaUrl } from '../services/api';
import type {
  AdminEmbarcacao,
  AdminResumo,
  LogAuditoria,
  Municipio,
  Porto,
  Usuario,
} from '../types/veleja';

interface AdminDashboardPageProps {
  usuario: Usuario | null;
  onNotify: (msg: Omit<ToastMessage, 'id'>) => void;
}

type AdminTab = 'resumo' | 'embarcacoes' | 'municipios' | 'portos' | 'rotas' | 'viagens';
type StatusFiltro = 'todas' | 'pendente' | 'aprovada' | 'reprovada';
type KpiKey = 'operadores' | 'aprovadas' | 'pendentes' | 'rotas' | 'portos' | 'municipios';

export function AdminDashboardPage({ usuario, onNotify }: AdminDashboardPageProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('resumo');
  const [selectedKpi, setSelectedKpi] = useState<KpiKey>('operadores');
  const [resumo, setResumo] = useState<AdminResumo | null>(null);
  const [embarcacoes, setEmbarcacoes] = useState<AdminEmbarcacao[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [logs, setLogs] = useState<LogAuditoria[]>([]);
  const [municipios, setMunicipios] = useState<Municipio[]>([]);
  const [portos, setPortos] = useState<Porto[]>([]);
  const [statusFiltro, setStatusFiltro] = useState<StatusFiltro>('todas');

  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Edicao de embarcacao
  const [editingVessel, setEditingVessel] = useState<AdminEmbarcacao | null>(null);
  const [editNome, setEditNome] = useState('');
  const [editTipo, setEditTipo] = useState('');
  const [editCapacidade, setEditCapacidade] = useState('60');
  const [editPiloto, setEditPiloto] = useState('');
  const [editDescricao, setEditDescricao] = useState('');
  const [editStatus, setEditStatus] = useState<'pendente' | 'aprovada' | 'reprovada'>('aprovada');
  const [editWifi, setEditWifi] = useState(false);
  const [editBanheiro, setEditBanheiro] = useState(true);
  const [editColetes, setEditColetes] = useState(true);
  const [editCamarote, setEditCamarote] = useState(false);
  const [savingVessel, setSavingVessel] = useState(false);

  // Publicar viagem para embarcacao
  const [tripVessel, setTripVessel] = useState<AdminEmbarcacao | null>(null);
  const [tripRotaId, setTripRotaId] = useState<number | ''>('');
  const [tripData, setTripData] = useState(() => new Date().toISOString().slice(0, 10));
  const [tripPartida, setTripPartida] = useState('08:30');
  const [tripChegada, setTripChegada] = useState('09:15');
  const [tripPreco, setTripPreco] = useState('25.00');
  const [tripVagas, setTripVagas] = useState('50');
  const [savingTrip, setSavingTrip] = useState(false);

  // Formulario de Municipio
  const [editingMunId, setEditingMunId] = useState<number | null>(null);
  const [munNome, setMunNome] = useState('');
  const [munUf, setMunUf] = useState('PA');
  const [munRegiao, setMunRegiao] = useState('');
  const [munDescricao, setMunDescricao] = useState('');
  const [munImagemUrl, setMunImagemUrl] = useState('');
  const [munAtivo, setMunAtivo] = useState(true);
  const [savingMun, setSavingMun] = useState(false);

  // Formulario de Porto
  const [editingPortoId, setEditingPortoId] = useState<number | null>(null);
  const [portoMunicipioId, setPortoMunicipioId] = useState<number | ''>('');
  const [portoNome, setPortoNome] = useState('');
  const [portoEndereco, setPortoEndereco] = useState('');
  const [portoPonto, setPortoPonto] = useState('');
  const [portoMapaUrl, setPortoMapaUrl] = useState('');
  const [portoObs, setPortoObs] = useState('');
  const [portoCobertura, setPortoCobertura] = useState(false);
  const [portoAcessibilidade, setPortoAcessibilidade] = useState(false);
  const [portoBilheteria, setPortoBilheteria] = useState(false);
  const [portoAtivo, setPortoAtivo] = useState(true);
  const [savingPorto, setSavingPorto] = useState(false);
  const [expandedPortoId, setExpandedPortoId] = useState<number | null>(null);
  const [selectedVesselForPort, setSelectedVesselForPort] = useState<number | ''>('');
  const [updatingPortVessel, setUpdatingPortVessel] = useState(false);

  // Formulario de Rota
  const [editingRotaId, setEditingRotaId] = useState<number | null>(null);
  const [rotaOrigemId, setRotaOrigemId] = useState<number | ''>('');
  const [rotaDestinoId, setRotaDestinoId] = useState<number | ''>('');
  const [rotaDuracao, setRotaDuracao] = useState('45');
  const [rotaAtiva, setRotaAtiva] = useState(true);
  const [savingRota, setSavingRota] = useState(false);

  const isAdmin = usuario?.perfil === 'admin';

  const loadAll = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [resumoData, embData, munList, portoList] = await Promise.all([
        api.obterResumoAdmin(),
        api.listarEmbarcacoesAdmin(statusFiltro),
        api.listarMunicipiosAdmin(),
        api.listarPortosAdmin(),
      ]);
      setResumo(resumoData ?? null);
      setEmbarcacoes(embData?.embarcacoes ?? []);
      setCounts(embData?.counts ?? {});
      setLogs(embData?.logs ?? []);
      const safeMun = Array.isArray(munList) ? munList : [];
      const safePortos = Array.isArray(portoList) ? portoList : [];
      setMunicipios(safeMun);
      setPortos(safePortos);
      if (safeMun.length > 0 && portoMunicipioId === '') {
        setPortoMunicipioId(safeMun[0].id);
      }
      if (resumoData?.rotas && resumoData.rotas.length > 0 && tripRotaId === '') {
        setTripRotaId(resumoData.rotas[0].id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar painel administrativo.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, statusFiltro, portoMunicipioId, tripRotaId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleModeration(item: AdminEmbarcacao, action: 'aprovar' | 'reprovar') {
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
          ? `${item.nome} aprovada! ${item.total_viagens === 0 ? 'Publique uma viagem para aparecer em /viagens.' : 'Visível em /viagens.'}`
          : `${item.nome} reprovada na moderação.`;
      setFeedback(res.mensagem || msg);
      onNotify({
        type: action === 'aprovar' ? 'success' : 'info',
        text: msg,
        actionLabel: action === 'aprovar' ? 'Ver /viagens' : undefined,
        actionTo: action === 'aprovar' ? '/viagens' : undefined,
      });
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro na moderação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setProcessingId(null);
    }
  }

  function openEditVessel(item: AdminEmbarcacao) {
    setEditingVessel(item);
    setEditNome(item.nome);
    setEditTipo(item.tipo);
    setEditCapacidade(String(item.capacidade));
    setEditPiloto(item.nome_piloto);
    setEditDescricao(item.descricao);
    setEditStatus(item.status_aprovacao);
    setEditWifi(item.tem_wifi);
    setEditBanheiro(item.tem_banheiro);
    setEditColetes(item.tem_coletes);
    setEditCamarote(item.tem_camarote);
    setTripVessel(null);
  }

  async function handleSaveVessel(e: FormEvent) {
    e.preventDefault();
    if (!editingVessel) return;
    setSavingVessel(true);
    setError(null);
    try {
      await api.atualizarEmbarcacaoAdmin(editingVessel.id, {
        nome: editNome,
        tipo: editTipo,
        capacidade: Number(editCapacidade),
        nome_piloto: editPiloto,
        descricao: editDescricao,
        status_aprovacao: editStatus,
        tem_wifi: editWifi,
        tem_banheiro: editBanheiro,
        tem_coletes: editColetes,
        tem_camarote: editCamarote,
      });
      const msg = `Embarcação ${editNome} atualizada com sucesso.`;
      setFeedback(msg);
      onNotify({ type: 'success', text: msg });
      setEditingVessel(null);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar embarcação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setSavingVessel(false);
    }
  }

  async function handleCreateTrip(e: FormEvent) {
    e.preventDefault();
    if (!tripVessel || !tripRotaId) return;
    setSavingTrip(true);
    setError(null);
    try {
      await api.criarViagemAdmin({
        embarcacao_id: tripVessel.id,
        rota_id: Number(tripRotaId),
        data_partida: tripData,
        hora_partida: tripPartida,
        hora_chegada_estimada: tripChegada,
        preco_informativo: Number(tripPreco),
        vagas_totais: Number(tripVagas),
      });
      const msg = `Viagem publicada para ${tripVessel.nome}! Já disponível em /viagens.`;
      setFeedback(msg);
      onNotify({
        type: 'success',
        text: msg,
        actionLabel: 'Ver /viagens',
        actionTo: '/viagens',
      });
      setTripVessel(null);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao publicar viagem.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setSavingTrip(false);
    }
  }

  function resetMunForm() {
    setEditingMunId(null);
    setMunNome('');
    setMunUf('PA');
    setMunRegiao('');
    setMunDescricao('');
    setMunImagemUrl('');
    setMunAtivo(true);
  }

  function startEditMun(m: Municipio) {
    setEditingMunId(m.id);
    setMunNome(m.nome);
    setMunUf(m.uf);
    setMunRegiao(m.regiao_integracao || '');
    setMunDescricao(m.descricao || '');
    setMunImagemUrl(m.imagem_url || '');
    setMunAtivo(m.ativo);
  }

  async function handleSaveMunicipio(e: FormEvent) {
    e.preventDefault();
    setSavingMun(true);
    setError(null);
    try {
      const payload = {
        nome: munNome.trim(),
        uf: munUf.trim().toUpperCase(),
        regiao_integracao: munRegiao.trim(),
        descricao: munDescricao.trim(),
        latitude: null,
        longitude: null,
        imagem_url: munImagemUrl.trim() || null,
        ativo: munAtivo,
      };
      if (editingMunId) {
        await api.atualizarMunicipioAdmin(editingMunId, payload);
        onNotify({ type: 'success', text: `Município ${payload.nome} atualizado.` });
      } else {
        await api.criarMunicipioAdmin(payload);
        onNotify({ type: 'success', text: `Município ${payload.nome} cadastrado.` });
      }
      resetMunForm();
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar município.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setSavingMun(false);
    }
  }

  function resetPortoForm() {
    setEditingPortoId(null);
    setPortoNome('');
    setPortoEndereco('');
    setPortoPonto('');
    setPortoMapaUrl('');
    setPortoObs('');
    setPortoCobertura(false);
    setPortoAcessibilidade(false);
    setPortoBilheteria(false);
    setPortoAtivo(true);
  }

  function startEditPorto(p: Porto) {
    setEditingPortoId(p.id);
    setPortoMunicipioId(p.municipio_id);
    setPortoNome(p.nome);
    setPortoEndereco(p.endereco);
    setPortoPonto(p.ponto_embarque || '');
    setPortoMapaUrl(p.mapa_url || '');
    setPortoObs(p.observacoes_estrutura || '');
    setPortoCobertura(p.tem_cobertura);
    setPortoAcessibilidade(p.tem_acessibilidade);
    setPortoBilheteria(p.tem_bilheteria);
    setPortoAtivo(p.ativo);
  }

  async function handleSavePorto(e: FormEvent) {
    e.preventDefault();
    if (!portoMunicipioId) return;
    setSavingPorto(true);
    setError(null);
    try {
      const payload = {
        municipio_id: Number(portoMunicipioId),
        nome: portoNome.trim(),
        endereco: portoEndereco.trim(),
        ponto_embarque: portoPonto.trim(),
        observacoes_estrutura: portoObs.trim(),
        mapa_url: portoMapaUrl.trim() || null,
        tem_cobertura: portoCobertura,
        tem_acessibilidade: portoAcessibilidade,
        tem_bilheteria: portoBilheteria,
        ativo: portoAtivo,
      };
      if (editingPortoId) {
        await api.atualizarPortoAdmin(editingPortoId, payload);
        onNotify({ type: 'success', text: `Porto ${payload.nome} atualizado.` });
      } else {
        await api.criarPortoAdmin(payload);
        onNotify({ type: 'success', text: `Porto ${payload.nome} cadastrado.` });
      }
      resetPortoForm();
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar porto.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setSavingPorto(false);
    }
  }

  async function handleBindVesselToPort(portoId: number) {
    if (!selectedVesselForPort) return;
    setUpdatingPortVessel(true);
    setError(null);
    try {
      const res = await api.vincularEmbarcacaoPorto(portoId, Number(selectedVesselForPort));
      onNotify({ type: 'success', text: res.mensagem });
      setSelectedVesselForPort('');
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao vincular embarcação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setUpdatingPortVessel(false);
    }
  }

  async function handleSaveRota(e: FormEvent) {
    e.preventDefault();
    if (!rotaOrigemId || !rotaDestinoId) return;
    setSavingRota(true);
    setError(null);
    try {
      const payload = {
        porto_origem_id: Number(rotaOrigemId),
        porto_destino_id: Number(rotaDestinoId),
        duracao_min: Number(rotaDuracao),
        ativa: rotaAtiva,
      };
      if (editingRotaId) {
        await api.atualizarRotaAdmin(editingRotaId, payload);
        onNotify({ type: 'success', text: 'Rota atualizada com sucesso.' });
      } else {
        await api.criarRotaAdmin(payload);
        onNotify({ type: 'success', text: 'Rota cadastrada com sucesso.' });
      }
      setEditingRotaId(null);
      setRotaDuracao('45');
      setRotaAtiva(true);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar rota.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setSavingRota(false);
    }
  }

  async function handleUnbindVesselFromPort(portoId: number, embarcacaoId: number) {
    setUpdatingPortVessel(true);
    setError(null);
    try {
      const res = await api.desvincularEmbarcacaoPorto(portoId, embarcacaoId);
      onNotify({ type: 'info', text: res.mensagem });
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao desvincular embarcação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setUpdatingPortVessel(false);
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
              Entre com uma conta administrativa (ex.: admin@veleja.com.br) para gerenciar
              municípios, portos e aprovar embarcações.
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

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-5">
        <nav
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
          aria-label="Seções administrativas"
        >
          {[
            { key: 'resumo' as const, label: 'Visão Geral', icon: LayoutDashboard },
            {
              key: 'embarcacoes' as const,
              label: `Embarcações (${counts?.pendente ?? 0} pend.)`,
              icon: Ship,
            },
            {
              key: 'municipios' as const,
              label: `Municípios (${municipios.length})`,
              icon: Building2,
            },
            {
              key: 'rotas' as const,
              label: `Rotas (${resumo?.totais?.rotas_ativas ?? 0})`,
              icon: Route,
            },
            {
              key: 'viagens' as const,
              label: `Viagens futuras (${resumo?.totais?.viagens_ativas ?? 0})`,
              icon: CalendarPlus,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`touch-target shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-colors ${
                  active
                    ? 'bg-[var(--color-forest)] border-[var(--color-forest)] text-white'
                    : 'bg-white border-[var(--color-border)] text-[var(--color-text-primary)] hover:bg-[var(--color-sand)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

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

        {loading && !resumo ? (
          <div className="h-44 rounded-2xl bg-white border border-[var(--color-border)] animate-pulse" />
        ) : null}

        {activeTab === 'resumo' && resumo ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    key: 'operadores',
                    label: 'Operadores',
                    value: resumo.totais?.operadores ?? 0,
                    icon: Users,
                  },
                  {
                    key: 'aprovadas',
                    label: 'Barcos aprovados',
                    value: resumo.totais?.embarcacoes_aprovadas ?? 0,
                    icon: Ship,
                  },
                  {
                    key: 'pendentes',
                    label: 'Pendentes',
                    value: resumo.totais?.embarcacoes_pendentes ?? 0,
                    icon: ShieldCheck,
                  },
                  {
                    key: 'rotas',
                    label: 'Rotas ativas',
                    value: resumo.totais?.rotas_ativas ?? 0,
                    icon: Route,
                  },
                  {
                    key: 'portos',
                    label: 'Portos',
                    value: portos.length,
                    icon: Anchor,
                  },
                  {
                    key: 'municipios',
                    label: 'Municípios',
                    value: municipios.length,
                    icon: MapPin,
                  },
                ] as const
              ).map((kpi) => {
                const Icon = kpi.icon;
                const isSelected = selectedKpi === kpi.key;
                return (
                  <button
                    key={kpi.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedKpi(kpi.key)}
                    className={`text-left bg-white rounded-2xl border p-4 space-y-1 transition-all ${
                      isSelected
                        ? 'border-[var(--color-forest)] ring-2 ring-[var(--color-forest)]/20 shadow-sm'
                        : 'border-[var(--color-border)] hover:border-[var(--color-water)]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[var(--color-text-secondary)]">
                      <span className="text-xs font-semibold">{kpi.label}</span>
                      <Icon className="w-4 h-4 text-[var(--color-forest)]" />
                    </div>
                    <p className="text-2xl font-bold text-[var(--color-text-primary)]">
                      {kpi.value}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedKpi === 'operadores' ? (
              <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  Operadores cadastrados ({resumo.operadores?.length ?? 0})
                </h2>
                {(resumo.operadores ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Nenhum operador cadastrado.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(resumo.operadores ?? []).map((op) => (
                      <div
                        key={op.id}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-sand)] text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--color-text-primary)] truncate">
                            {op.nome}
                          </p>
                          <p className="text-[var(--color-text-secondary)] truncate">{op.email}</p>
                        </div>
                        <span className="shrink-0 font-semibold text-[var(--color-forest)]">
                          {op.total_embarcacoes} barco(s)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {selectedKpi === 'aprovadas' || selectedKpi === 'pendentes' ? (
              <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    {selectedKpi === 'aprovadas' ? 'Barcos aprovados' : 'Barcos pendentes'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFiltro(selectedKpi === 'aprovadas' ? 'aprovada' : 'pendente');
                      setActiveTab('embarcacoes');
                    }}
                    className="text-xs font-semibold text-[var(--color-water)] underline"
                  >
                    Gerenciar na aba Embarcações
                  </button>
                </div>
                {(() => {
                  const target = selectedKpi === 'aprovadas' ? 'aprovada' : 'pendente';
                  const list = embarcacoes.filter((e) => e.status_aprovacao === target);
                  if (list.length === 0) {
                    return (
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Nenhuma embarcação {target === 'aprovada' ? 'aprovada' : 'pendente'} no
                        momento.
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-2">
                      {list.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-sand)] text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-[var(--color-text-primary)] truncate">
                              {b.nome}
                            </p>
                            <p className="text-[var(--color-text-secondary)] truncate">
                              {b.tipo} • {b.capacidade} lugares • {b.operador_nome}
                            </p>
                          </div>
                          <span className="shrink-0 font-semibold text-[var(--color-forest)]">
                            {b.total_viagens} viagem(ns)
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </section>
            ) : null}

            {selectedKpi === 'rotas' ? (
              <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
                <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                  Rotas ativas ({resumo.rotas?.length ?? 0})
                </h2>
                {(resumo.rotas ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Nenhuma rota ativa cadastrada.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(resumo.rotas ?? []).map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-sand)] text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--color-text-primary)] truncate">
                            {r.municipio_origem} → {r.municipio_destino}
                          </p>
                          <p className="text-[var(--color-text-secondary)] truncate">
                            {r.porto_origem} → {r.porto_destino}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold text-[var(--color-water)]">
                          {r.duracao_min} min
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {selectedKpi === 'portos' ? (
              <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    Portos cadastrados ({portos.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('portos')}
                    className="text-xs font-semibold text-[var(--color-water)] underline"
                  >
                    Gerenciar portos e barcos
                  </button>
                </div>
                {portos.length === 0 ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Nenhum porto cadastrado.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {portos.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-sand)] text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--color-text-primary)] truncate">
                            {p.nome}
                          </p>
                          <p className="text-[var(--color-text-secondary)] truncate">
                            {p.municipio_nome} ({p.municipio_uf ?? 'PA'}) • {p.endereco}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold text-[var(--color-forest)]">
                          {p.total_embarcacoes ?? p.embarcacoes?.length ?? 0} barco(s)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            {selectedKpi === 'municipios' ? (
              <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    Municípios cadastrados ({municipios.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('municipios')}
                    className="text-xs font-semibold text-[var(--color-water)] underline"
                  >
                    Gerenciar municípios
                  </button>
                </div>
                {municipios.length === 0 ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Nenhum município cadastrado.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {municipios.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-sand)] text-xs"
                      >
                        <span className="font-bold text-[var(--color-text-primary)] truncate">
                          {m.nome} ({m.uf})
                        </span>
                        <span className="shrink-0 text-[var(--color-text-secondary)]">
                          {m.regiao_integracao || 'Pará'} • {m.ativo ? 'Ativo' : 'Inativo'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'embarcacoes' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {(
                [
                  { key: 'todas', label: `Todas (${counts?.todas ?? embarcacoes.length})` },
                  { key: 'pendente', label: `Pendentes (${counts?.pendente ?? 0})` },
                  { key: 'aprovada', label: `Aprovadas (${counts?.aprovada ?? 0})` },
                  { key: 'reprovada', label: `Reprovadas (${counts?.reprovada ?? 0})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFiltro(f.key)}
                  className={`touch-target shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    statusFiltro === f.key
                      ? 'bg-[var(--color-water)] border-[var(--color-water)] text-white'
                      : 'bg-white border-[var(--color-border)] text-[var(--color-text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {embarcacoes.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-[var(--color-border)] text-center text-sm text-[var(--color-text-secondary)]">
                Nenhuma embarcação encontrada neste filtro.
              </div>
            ) : (
              <div className="space-y-3">
                {embarcacoes.map((item) => (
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
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-base font-bold text-[var(--color-text-primary)] leading-snug break-words">
                            {item.nome}
                          </h2>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                              item.status_aprovacao === 'aprovada'
                                ? 'bg-[var(--color-forest)]/15 text-[var(--color-forest)]'
                                : item.status_aprovacao === 'pendente'
                                  ? 'bg-[var(--color-terracotta)]/15 text-[var(--color-terracotta)]'
                                  : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {item.status_aprovacao}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--color-text-secondary)] break-words">
                          {item.tipo} • Capacidade: {item.capacidade} • Piloto: {item.nome_piloto}
                        </p>
                        <p className="text-xs text-[var(--color-water)] mt-0.5 break-all">
                          Operador: {item.operador_nome} ({item.operador_email}) •{' '}
                          {item.total_viagens} viagem(ns)
                        </p>
                      </div>
                    </div>

                    {item.status_aprovacao === 'aprovada' && item.total_viagens === 0 ? (
                      <div className="p-2.5 rounded-xl bg-[var(--color-sand)] border border-[var(--color-border)] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--color-text-primary)] font-medium">
                          Aprovado, mas sem viagens cadastradas para aparecer em /viagens.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTripVessel(item);
                            setEditingVessel(null);
                          }}
                          className="shrink-0 font-bold text-[var(--color-forest)] underline"
                        >
                          Publicar viagem
                        </button>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={processingId === item.id}
                        onClick={() => handleModeration(item, 'aprovar')}
                        className="touch-target inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--color-forest)] text-white text-xs font-semibold px-3.5 py-2"
                      >
                        <Check className="w-4 h-4" />
                        <span>Aprovar</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === item.id}
                        onClick={() => handleModeration(item, 'reprovar')}
                        className="touch-target inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--color-terracotta)] text-white text-xs font-semibold px-3.5 py-2"
                      >
                        <X className="w-4 h-4" />
                        <span>Reprovar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditVessel(item)}
                        className="touch-target inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--color-border)] bg-white text-[var(--color-text-primary)] text-xs font-semibold px-3.5 py-2"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>Editar perfil</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTripVessel(item);
                          setEditingVessel(null);
                        }}
                        className="touch-target inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--color-water)] text-[var(--color-water)] bg-white text-xs font-semibold px-3.5 py-2"
                      >
                        <CalendarPlus className="w-4 h-4" />
                        <span>Nova viagem</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {editingVessel ? (
              <form
                onSubmit={handleSaveVessel}
                className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                    Editar perfil: {editingVessel.nome}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingVessel(null)}
                    className="text-xs font-semibold text-[var(--color-text-secondary)]"
                  >
                    Fechar
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={editNome}
                    onChange={(e) => setEditNome(e.target.value)}
                    placeholder="Nome da embarcação"
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={editTipo}
                    onChange={(e) => setEditTipo(e.target.value)}
                    placeholder="Tipo"
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={editCapacidade}
                    onChange={(e) => setEditCapacidade(e.target.value)}
                    placeholder="Capacidade"
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={editPiloto}
                    onChange={(e) => setEditPiloto(e.target.value)}
                    placeholder="Piloto"
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                </div>

                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as 'pendente' | 'aprovada' | 'reprovada')
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                >
                  <option value="aprovada">Aprovada</option>
                  <option value="pendente">Pendente</option>
                  <option value="reprovada">Reprovada</option>
                </select>

                <textarea
                  rows={2}
                  value={editDescricao}
                  onChange={(e) => setEditDescricao(e.target.value)}
                  placeholder="Descrição"
                  className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { label: 'Wi-Fi', checked: editWifi, set: setEditWifi },
                    { label: 'Banheiro', checked: editBanheiro, set: setEditBanheiro },
                    { label: 'Coletes', checked: editColetes, set: setEditColetes },
                    { label: 'Camarote', checked: editCamarote, set: setEditCamarote },
                  ].map((opt) => (
                    <label key={opt.label} className="flex items-center gap-2 p-2 rounded-lg bg-[var(--color-sand)]">
                      <input
                        type="checkbox"
                        checked={opt.checked}
                        onChange={(e) => opt.set(e.target.checked)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={savingVessel}
                  className="touch-target w-full rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-2.5"
                >
                  {savingVessel ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </form>
            ) : null}

            {tripVessel && resumo && resumo.rotas.length > 0 ? (
              <form
                onSubmit={handleCreateTrip}
                className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                    Publicar viagem: {tripVessel.nome}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTripVessel(null)}
                    className="text-xs font-semibold text-[var(--color-text-secondary)]"
                  >
                    Fechar
                  </button>
                </div>

                <select
                  value={tripRotaId}
                  onChange={(e) => setTripRotaId(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                >
                  {resumo.rotas.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.municipio_origem} → {r.municipio_destino} ({r.duracao_min} min)
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="date"
                    required
                    value={tripData}
                    onChange={(e) => setTripData(e.target.value)}
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                  <input
                    type="time"
                    required
                    value={tripPartida}
                    onChange={(e) => setTripPartida(e.target.value)}
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                  <input
                    type="time"
                    required
                    value={tripChegada}
                    onChange={(e) => setTripChegada(e.target.value)}
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={tripPreco}
                    onChange={(e) => setTripPreco(e.target.value)}
                    placeholder="Preço (R$)"
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={tripVagas}
                    onChange={(e) => setTripVagas(e.target.value)}
                    placeholder="Vagas"
                    className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingTrip}
                  className="touch-target w-full rounded-xl bg-[var(--color-water)] text-white text-sm font-semibold py-2.5"
                >
                  {savingTrip ? 'Publicando...' : 'Publicar viagem'}
                </button>
              </form>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'municipios' ? (
          <div className="space-y-4">
            <form
              onSubmit={handleSaveMunicipio}
              className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-[var(--color-forest)]" />
                  <span>{editingMunId ? 'Editar município' : 'Adicionar município'}</span>
                </h2>
                {editingMunId ? (
                  <button
                    type="button"
                    onClick={resetMunForm}
                    className="text-xs font-semibold text-[var(--color-text-secondary)]"
                  >
                    Cancelar edição
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={munNome}
                  onChange={(e) => setMunNome(e.target.value)}
                  placeholder="Nome (ex.: Cametá)"
                  className="sm:col-span-2 rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  maxLength={2}
                  value={munUf}
                  onChange={(e) => setMunUf(e.target.value.toUpperCase())}
                  placeholder="UF"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={munRegiao}
                  onChange={(e) => setMunRegiao(e.target.value)}
                  placeholder="Região (ex.: Marajó, Baixo Tocantins)"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={munImagemUrl}
                  onChange={(e) => setMunImagemUrl(e.target.value)}
                  placeholder="URL da imagem/capa (opcional)"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
              </div>

              <textarea
                rows={2}
                value={munDescricao}
                onChange={(e) => setMunDescricao(e.target.value)}
                placeholder="Descrição informativa do município"
                className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
              />

              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                <input
                  type="checkbox"
                  checked={munAtivo}
                  onChange={(e) => setMunAtivo(e.target.checked)}
                />
                <span>Município ativo na plataforma</span>
              </label>

              <button
                type="submit"
                disabled={savingMun}
                className="touch-target w-full rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-2.5"
              >
                {savingMun ? 'Salvando...' : editingMunId ? 'Atualizar município' : 'Cadastrar município'}
              </button>
            </form>

            <div className="space-y-2">
              {municipios.map((m) => (
                <div
                  key={m.id}
                  className="bg-white rounded-2xl border border-[var(--color-border)] p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--color-text-primary)] truncate">
                      {m.nome} ({m.uf})
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)] truncate">
                      {m.regiao_integracao || 'Sem região'} • {m.ativo ? 'Ativo' : 'Inativo'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEditMun(m)}
                    className="touch-target shrink-0 px-3 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold"
                  >
                    Editar
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {activeTab === 'portos' ? (
          <div className="space-y-4">
            <form
              onSubmit={handleSavePorto}
              className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-[var(--color-forest)]" />
                  <span>{editingPortoId ? 'Editar porto/terminal' : 'Adicionar porto/terminal'}</span>
                </h2>
                {editingPortoId ? (
                  <button
                    type="button"
                    onClick={resetPortoForm}
                    className="text-xs font-semibold text-[var(--color-text-secondary)]"
                  >
                    Cancelar edição
                  </button>
                ) : null}
              </div>

              {municipios.length === 0 ? (
                <div className="p-3 rounded-xl bg-[var(--color-sand)] border border-[var(--color-border)] text-xs flex items-center justify-between gap-2">
                  <span className="text-[var(--color-text-primary)] font-medium">
                    Nenhum município cadastrado. Cadastre um município antes de criar um porto.
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('municipios')}
                    className="shrink-0 font-bold text-[var(--color-forest)] underline"
                  >
                    Ir para Municípios
                  </button>
                </div>
              ) : (
                <select
                  required
                  value={portoMunicipioId}
                  onChange={(e) => setPortoMunicipioId(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                >
                  {municipios.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome} ({m.uf})
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={portoNome}
                  onChange={(e) => setPortoNome(e.target.value)}
                  placeholder="Nome do porto (ex.: Terminal de Icoaraci)"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={portoEndereco}
                  onChange={(e) => setPortoEndereco(e.target.value)}
                  placeholder="Endereço / referência"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={portoPonto}
                  onChange={(e) => setPortoPonto(e.target.value)}
                  placeholder="Ponto de embarque (opcional)"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={portoMapaUrl}
                  onChange={(e) => setPortoMapaUrl(e.target.value)}
                  placeholder="URL do mapa (opcional)"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
              </div>

              <textarea
                rows={2}
                value={portoObs}
                onChange={(e) => setPortoObs(e.target.value)}
                placeholder="Observações de estrutura/segurança"
                className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {[
                  { label: 'Cobertura', checked: portoCobertura, set: setPortoCobertura },
                  {
                    label: 'Acessibilidade',
                    checked: portoAcessibilidade,
                    set: setPortoAcessibilidade,
                  },
                  { label: 'Bilheteria', checked: portoBilheteria, set: setPortoBilheteria },
                  { label: 'Ativo', checked: portoAtivo, set: setPortoAtivo },
                ].map((opt) => (
                  <label key={opt.label} className="flex items-center gap-2 p-2 rounded-lg bg-[var(--color-sand)]">
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={savingPorto}
                className="touch-target w-full rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-2.5"
              >
                {savingPorto ? 'Salvando...' : editingPortoId ? 'Atualizar porto' : 'Cadastrar porto'}
              </button>
            </form>

            <div className="space-y-2">
              {portos.map((p) => {
                const isExpanded = expandedPortoId === p.id;
                const linkedVessels = p.embarcacoes ?? [];
                const availableVessels = embarcacoes.filter(
                  (emb) => !linkedVessels.some((lv) => lv.id === emb.id),
                );
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-[var(--color-border)] p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--color-text-primary)] truncate">
                          {p.nome}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)] truncate">
                          {p.municipio_nome} ({p.municipio_uf ?? 'PA'}) • {p.endereco} •{' '}
                          {p.ativo ? 'Ativo' : 'Inativo'} • {p.total_embarcacoes ?? linkedVessels.length}{' '}
                          barco(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedPortoId(isExpanded ? null : p.id);
                            setSelectedVesselForPort('');
                          }}
                          className="touch-target px-3 py-1.5 rounded-xl border border-[var(--color-water)] text-[var(--color-water)] text-xs font-semibold"
                        >
                          {isExpanded ? 'Ocultar barcos' : `Barcos (${p.total_embarcacoes ?? linkedVessels.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditPorto(p)}
                          className="touch-target px-3 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold"
                        >
                          Editar
                        </button>
                      </div>
                    </div>

                    {isExpanded ? (
                      <div className="pt-2 border-t border-[var(--color-border)] space-y-2.5">
                        <p className="text-xs font-bold text-[var(--color-text-primary)]">
                          Controle de Embarcações no {p.nome}
                        </p>
                        {linkedVessels.length === 0 ? (
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            Nenhuma embarcação vinculada a este porto.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {linkedVessels.map((lv) => (
                              <div
                                key={lv.id}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--color-sand)] text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[var(--color-text-primary)] truncate">
                                    {lv.nome} ({lv.status_aprovacao})
                                  </p>
                                  <p className="text-[var(--color-text-secondary)] truncate">
                                    {lv.tipo} • {lv.capacidade} lugares • {lv.operador_nome}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={updatingPortVessel}
                                  onClick={() => handleUnbindVesselFromPort(p.id, lv.id)}
                                  className="shrink-0 font-semibold text-[var(--color-terracotta)] hover:underline"
                                >
                                  Remover
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {availableVessels.length > 0 ? (
                          <div className="flex items-center gap-2 pt-1">
                            <select
                              value={selectedVesselForPort}
                              onChange={(e) =>
                                setSelectedVesselForPort(
                                  e.target.value ? Number(e.target.value) : '',
                                )
                              }
                              className="flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-xs"
                            >
                              <option value="">Selecionar barco para vincular...</option>
                              {availableVessels.map((av) => (
                                <option key={av.id} value={av.id}>
                                  {av.nome} ({av.status_aprovacao})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!selectedVesselForPort || updatingPortVessel}
                              onClick={() => handleBindVesselToPort(p.id)}
                              className="touch-target shrink-0 px-3.5 py-2 rounded-xl bg-[var(--color-forest)] text-white text-xs font-semibold"
                            >
                              Vincular barco
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {activeTab === 'rotas' ? (
          <div className="space-y-4">
            <form
              onSubmit={handleSaveRota}
              className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-[var(--color-forest)]" />
                  <span>{editingRotaId ? 'Editar rota' : 'Cadastrar nova rota'}</span>
                </h2>
                {editingRotaId ? (
                  <button
                    type="button"
                    onClick={() => setEditingRotaId(null)}
                    className="text-xs font-semibold text-[var(--color-text-secondary)]"
                  >
                    Cancelar edição
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  required
                  value={rotaOrigemId}
                  onChange={(e) => setRotaOrigemId(Number(e.target.value))}
                  className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Porto de origem...</option>
                  {portos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} ({p.municipio_nome})
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={rotaDestinoId}
                  onChange={(e) => setRotaDestinoId(Number(e.target.value))}
                  className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Porto de destino...</option>
                  {portos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} ({p.municipio_nome})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                <input
                  type="number"
                  min={1}
                  required
                  value={rotaDuracao}
                  onChange={(e) => setRotaDuracao(e.target.value)}
                  placeholder="Duração (min)"
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                  <input
                    type="checkbox"
                    checked={rotaAtiva}
                    onChange={(e) => setRotaAtiva(e.target.checked)}
                  />
                  <span>Rota ativa</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingRota}
                className="touch-target w-full rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-2.5"
              >
                {savingRota ? 'Salvando...' : editingRotaId ? 'Atualizar rota' : 'Cadastrar rota'}
              </button>
            </form>

            <div className="space-y-2">
              {(resumo?.rotas ?? []).map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-[var(--color-border)] p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--color-text-primary)] truncate">
                      {r.municipio_origem} → {r.municipio_destino}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)] truncate">
                      {r.porto_origem} → {r.porto_destino} • {r.duracao_min} min
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {activeTab === 'viagens' ? (
          <section className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Viagens futuras ({resumo?.viagens?.length ?? 0})
            </h2>
            {(resumo?.viagens ?? []).length === 0 ? (
              <p className="text-xs text-[var(--color-text-secondary)]">
                Nenhuma viagem futura ativa no momento.
              </p>
            ) : (
              <div className="space-y-2">
                {(resumo?.viagens ?? []).map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-sand)] text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[var(--color-text-primary)] truncate">
                        {v.embarcacao_nome} — {v.origem_municipio} → {v.destino_municipio}
                      </p>
                      <p className="text-[var(--color-text-secondary)] truncate">
                        {v.data_partida} • {v.hora_partida} → {v.hora_chegada_estimada} •{' '}
                        {v.vagas_disponiveis}/{v.vagas_totais} vagas
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold text-[var(--color-forest)]">
                      R$ {v.preco_informativo.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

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
