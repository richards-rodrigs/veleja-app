import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Edit3,
  PlusCircle,
  Ship,
  Upload,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { formatCurrencyBrl } from '../components/BookingFooter';
import type { ToastMessage } from '../components/Toast';
import { api, resolveMediaUrl } from '../services/api';
import type { OperadorEmbarcacao, Rota, Usuario } from '../types/veleja';

interface VesselDashboardPageProps {
  usuario: Usuario | null;
  onNotify: (msg: Omit<ToastMessage, 'id'>) => void;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function VesselDashboardPage({ usuario, onNotify }: VesselDashboardPageProps) {
  const [vessels, setVessels] = useState<OperadorEmbarcacao[]>([]);
  const [rotas, setRotas] = useState<Rota[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Edicao de embarcacao selecionada
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editNome, setEditNome] = useState('');
  const [editTipo, setEditTipo] = useState('');
  const [editCapacidade, setEditCapacidade] = useState('60');
  const [editPiloto, setEditPiloto] = useState('');
  const [editDescricao, setEditDescricao] = useState('');
  const [editWifi, setEditWifi] = useState(false);
  const [editCartaoPassagem, setEditCartaoPassagem] = useState(false);
  const [editCartaoLanchonete, setEditCartaoLanchonete] = useState(false);
  const [editJanta, setEditJanta] = useState(false);
  const [editColetes, setEditColetes] = useState(true);
  const [editBanheiro, setEditBanheiro] = useState(true);
  const [editCamarote, setEditCamarote] = useState(false);
  const [editFoto, setEditFoto] = useState<File | null>(null);
  const [editPreviewUrl, setEditPreviewUrl] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Nova embarcacao
  const [showCreateVessel, setShowCreateVessel] = useState(false);
  const [newNome, setNewNome] = useState('');
  const [newTipo, setNewTipo] = useState('Lancha rápida');
  const [newCapacidade, setNewCapacidade] = useState('50');
  const [newPiloto, setNewPiloto] = useState('');
  const [newDescricao, setNewDescricao] = useState('');
  const [newFoto, setNewFoto] = useState<File | null>(null);
  const [newPreviewUrl, setNewPreviewUrl] = useState<string | null>(null);
  const [creatingVessel, setCreatingVessel] = useState(false);

  // Nova viagem
  const [tripVesselId, setTripVesselId] = useState<number | ''>('');
  const [tripRotaId, setTripRotaId] = useState<number | ''>('');
  const [tripData, setTripData] = useState(() => new Date().toISOString().slice(0, 10));
  const [tripPartida, setTripPartida] = useState('09:00');
  const [tripChegada, setTripChegada] = useState('09:45');
  const [tripPreco, setTripPreco] = useState('25.00');
  const [tripVagas, setTripVagas] = useState('40');
  const [creatingTrip, setCreatingTrip] = useState(false);

  const isAuthorized = Boolean(
    usuario && (usuario.perfil === 'embarcacao' || usuario.perfil === 'admin'),
  );

  useEffect(() => {
    return () => {
      if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
    };
  }, [editPreviewUrl]);

  useEffect(() => {
    return () => {
      if (newPreviewUrl) URL.revokeObjectURL(newPreviewUrl);
    };
  }, [newPreviewUrl]);

  async function loadData() {
    if (!isAuthorized) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [embList, rotasList] = await Promise.all([
        api.listarEmbarcacoesOperador(),
        api.listarRotas(),
      ]);
      setVessels(embList);
      setRotas(rotasList);

      const firstApproved = embList.find((e) => e.status_aprovacao === 'aprovada');
      if (firstApproved && (tripVesselId === '' || !embList.some((e) => e.id === tripVesselId))) {
        setTripVesselId(firstApproved.id);
      }
      if (rotasList.length > 0 && tripRotaId === '') {
        setTripRotaId(rotasList[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados do operador.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthorized, usuario?.id]);

  function handleSelectImage(
    e: ChangeEvent<HTMLInputElement>,
    setFile: (file: File | null) => void,
    setPreview: (url: string | null) => void,
    currentPreview: string | null,
  ) {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setFile(null);
      if (currentPreview) URL.revokeObjectURL(currentPreview);
      setPreview(null);
      return;
    }

    if (!ALLOWED_MIME.has(file.type)) {
      const msg = 'Formato inválido. Selecione uma imagem .jpg, .jpeg, .png ou .webp.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      const msg = 'A foto excede o limite de 5 MB.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
      e.target.value = '';
      return;
    }

    setError(null);
    if (currentPreview) URL.revokeObjectURL(currentPreview);
    setFile(file);
    setPreview(URL.createObjectURL(file));
  }

  function openEdit(vessel: OperadorEmbarcacao) {
    setEditingId(vessel.id);
    setEditNome(vessel.nome);
    setEditTipo(vessel.tipo);
    setEditCapacidade(String(vessel.capacidade));
    setEditPiloto(vessel.nome_piloto);
    setEditDescricao(vessel.descricao);
    setEditWifi(vessel.tem_wifi);
    setEditCartaoPassagem(vessel.aceita_cartao_passagem);
    setEditCartaoLanchonete(vessel.aceita_cartao_lanchonete);
    setEditJanta(vessel.serve_janta);
    setEditColetes(vessel.tem_coletes);
    setEditBanheiro(vessel.tem_banheiro);
    setEditCamarote(vessel.tem_camarote);
    setEditFoto(null);
    if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
    setEditPreviewUrl(null);
    setFeedback(null);
    setError(null);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setSavingEdit(true);
    setFeedback(null);
    setError(null);

    try {
      const fd = new FormData();
      fd.append('nome', editNome);
      fd.append('tipo', editTipo);
      fd.append('capacidade', editCapacidade);
      fd.append('nome_piloto', editPiloto);
      fd.append('descricao', editDescricao);
      fd.append('tem_wifi', String(editWifi));
      fd.append('aceita_cartao_passagem', String(editCartaoPassagem));
      fd.append('aceita_cartao_lanchonete', String(editCartaoLanchonete));
      fd.append('serve_janta', String(editJanta));
      fd.append('tem_coletes', String(editColetes));
      fd.append('tem_banheiro', String(editBanheiro));
      fd.append('tem_camarote', String(editCamarote));
      if (editFoto) {
        fd.append('foto', editFoto);
      }

      await api.atualizarEmbarcacaoOperador(editingId, fd);
      const msg = 'Dados e foto da embarcação atualizados com sucesso!';
      setFeedback(msg);
      onNotify({ type: 'success', text: msg });
      setEditingId(null);
      setEditFoto(null);
      if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl);
      setEditPreviewUrl(null);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar embarcação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCreateVessel(e: FormEvent) {
    e.preventDefault();
    setCreatingVessel(true);
    setFeedback(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('nome', newNome);
      fd.append('tipo', newTipo);
      fd.append('capacidade', newCapacidade);
      fd.append('nome_piloto', newPiloto);
      fd.append('descricao', newDescricao);
      fd.append('tem_coletes', 'true');
      fd.append('tem_banheiro', 'true');
      if (newFoto) {
        fd.append('foto', newFoto);
      }
      await api.criarEmbarcacaoOperador(fd);
      const msg = 'Embarcação cadastrada e enviada para aprovação do administrador.';
      setFeedback(msg);
      onNotify({ type: 'success', text: msg });
      setShowCreateVessel(false);
      setNewNome('');
      setNewPiloto('');
      setNewDescricao('');
      setNewFoto(null);
      if (newPreviewUrl) URL.revokeObjectURL(newPreviewUrl);
      setNewPreviewUrl(null);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao cadastrar embarcação.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setCreatingVessel(false);
    }
  }

  async function handleCreateTrip(e: FormEvent) {
    e.preventDefault();
    if (!tripVesselId || !tripRotaId) return;
    setCreatingTrip(true);
    setFeedback(null);
    setError(null);
    try {
      await api.criarViagemOperador({
        embarcacao_id: Number(tripVesselId),
        rota_id: Number(tripRotaId),
        data_partida: tripData,
        hora_partida: tripPartida,
        hora_chegada_estimada: tripChegada,
        preco_informativo: Number(tripPreco),
        vagas_totais: Number(tripVagas),
      });
      const msg = 'Nova viagem publicada com sucesso!';
      setFeedback(msg);
      onNotify({ type: 'success', text: msg });
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao publicar viagem.';
      setError(msg);
      onNotify({ type: 'error', text: msg });
    } finally {
      setCreatingTrip(false);
    }
  }

  if (!isAuthorized) {
    return (
      <div className="min-h-[100dvh] pb-24 bg-[var(--color-sand)]">
        <AppHeader usuario={usuario} subtitle="Portal do Operador" />
        <main className="max-w-xl mx-auto px-4 pt-6">
          <div className="bg-white rounded-2xl border border-[var(--color-border)] p-6 text-center space-y-3">
            <Ship className="w-10 h-10 text-[var(--color-forest)] mx-auto" />
            <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
              Acesso exclusivo para operadores
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Entre com uma conta de operador (ex.: operador@veleja.com.br) para gerenciar
              suas embarcações e publicar horários.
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

  const approvedVessels = vessels.filter((v) => v.status_aprovacao === 'aprovada');

  return (
    <div className="min-h-[100dvh] pb-24 bg-[var(--color-sand)]">
      <AppHeader usuario={usuario} subtitle="Portal do Operador" />

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-5">
        {feedback ? (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-[var(--color-forest)] text-white text-sm font-medium flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="break-words">{feedback}</span>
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
            Minhas Embarcações
          </h1>
          <button
            type="button"
            onClick={() => setShowCreateVessel((prev) => !prev)}
            className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-forest)] text-white text-xs font-semibold px-3.5 py-2 shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Nova embarcação</span>
          </button>
        </div>

        {showCreateVessel ? (
          <form
            onSubmit={handleCreateVessel}
            className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
          >
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Cadastrar embarcação
            </h2>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)]">
                Nome da embarcação
              </label>
              <input
                type="text"
                required
                value={newNome}
                onChange={(e) => setNewNome(e.target.value)}
                placeholder="Ex.: Lancha Tapajós"
                className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Tipo
                </label>
                <input
                  type="text"
                  required
                  value={newTipo}
                  onChange={(e) => setNewTipo(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Capacidade
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={newCapacidade}
                  onChange={(e) => setNewCapacidade(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                Nome do piloto / comandante
              </label>
              <input
                type="text"
                required
                value={newPiloto}
                onChange={(e) => setNewPiloto(e.target.value)}
                placeholder="Comandante ..."
                className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                Descrição
              </label>
              <textarea
                rows={2}
                value={newDescricao}
                onChange={(e) => setNewDescricao(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2 text-base"
              />
            </div>

            <div className="space-y-2 max-w-full overflow-hidden">
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)]">
                Foto (.jpg, .jpeg, .png, .webp até 5 MB)
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                onChange={(e) =>
                  handleSelectImage(e, setNewFoto, setNewPreviewUrl, newPreviewUrl)
                }
                className="w-full max-w-full text-sm text-[var(--color-text-secondary)]"
              />
              {newPreviewUrl ? (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--color-sand)] border border-[var(--color-border)]">
                  <img
                    src={newPreviewUrl}
                    alt="Pré-visualização da nova embarcação"
                    className="w-16 h-16 rounded-lg object-cover shrink-0"
                  />
                  <span className="text-xs font-medium text-[var(--color-text-primary)] truncate">
                    {newFoto?.name}
                  </span>
                </div>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={creatingVessel}
              className="touch-target w-full rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-2.5"
            >
              {creatingVessel ? 'Enviando...' : 'Enviar para aprovação'}
            </button>
          </form>
        ) : null}

        {loading ? (
          <div className="h-44 rounded-2xl bg-white border border-[var(--color-border)] animate-pulse" />
        ) : (
          <div className="space-y-4">
            {vessels.map((vessel) => (
              <div
                key={vessel.id}
                className="bg-white rounded-2xl border border-[var(--color-border)] overflow-hidden"
              >
                <div className="flex gap-3 p-3.5 items-start">
                  <img
                    src={resolveMediaUrl(vessel.foto_url)}
                    alt={vessel.nome}
                    className="w-20 h-20 rounded-xl object-cover shrink-0 bg-[var(--color-sand)]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-[var(--color-text-primary)] leading-snug break-words">
                        {vessel.nome}
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          vessel.status_aprovacao === 'aprovada'
                            ? 'bg-[var(--color-forest)]/15 text-[var(--color-forest)]'
                            : vessel.status_aprovacao === 'pendente'
                              ? 'bg-[var(--color-terracotta)]/15 text-[var(--color-terracotta)]'
                              : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {vessel.status_aprovacao}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {vessel.tipo} • {vessel.capacidade} lugares
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)] truncate mt-0.5">
                      Piloto: {vessel.nome_piloto}
                    </p>
                  </div>
                </div>

                {vessel.viagens.length > 0 ? (
                  <div className="px-3.5 pb-3 space-y-1.5">
                    {vessel.viagens.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 text-xs bg-[var(--color-sand)] rounded-lg px-3 py-2"
                      >
                        <span className="font-medium text-[var(--color-text-primary)] truncate">
                          {t.origem_municipio} → {t.destino_municipio} ({t.hora_partida})
                        </span>
                        <span className="font-semibold text-[var(--color-forest)] shrink-0">
                          {formatCurrencyBrl(t.preco_informativo)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="border-t border-[var(--color-border)] px-3.5 py-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openEdit(vessel)}
                    className="touch-target inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-water)] px-3 py-1.5 rounded-lg hover:bg-[var(--color-sand)]"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Editar detalhes & foto</span>
                  </button>
                </div>

                {editingId === vessel.id ? (
                  <form
                    onSubmit={handleSaveEdit}
                    className="border-t border-[var(--color-border)] bg-[var(--color-sand)]/60 p-4 space-y-3"
                  >
                    <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                      Atualizar {vessel.nome}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                          Nome do barco
                        </label>
                        <input
                          type="text"
                          required
                          value={editNome}
                          onChange={(e) => setEditNome(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-base"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                          Nome do piloto
                        </label>
                        <input
                          type="text"
                          required
                          value={editPiloto}
                          onChange={(e) => setEditPiloto(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-base"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                          Tipo
                        </label>
                        <input
                          type="text"
                          required
                          value={editTipo}
                          onChange={(e) => setEditTipo(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-base"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                          Capacidade
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={editCapacidade}
                          onChange={(e) => setEditCapacidade(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-base"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                        Descrição
                      </label>
                      <textarea
                        rows={2}
                        value={editDescricao}
                        onChange={(e) => setEditDescricao(e.target.value)}
                        className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-base"
                      />
                    </div>

                    <div className="space-y-2 max-w-full overflow-hidden">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)]">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Alterar foto (.jpg, .jpeg, .png, .webp até 5 MB)</span>
                      </label>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        onChange={(e) =>
                          handleSelectImage(e, setEditFoto, setEditPreviewUrl, editPreviewUrl)
                        }
                        className="w-full max-w-full text-sm text-[var(--color-text-secondary)]"
                      />
                      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-[var(--color-border)]">
                        <img
                          src={editPreviewUrl || resolveMediaUrl(vessel.foto_url)}
                          alt={editPreviewUrl ? 'Pré-visualização da nova foto' : vessel.nome}
                          className="w-16 h-16 rounded-lg object-cover shrink-0 bg-[var(--color-sand)]"
                        />
                        <div className="min-w-0 text-xs">
                          <p className="font-semibold text-[var(--color-text-primary)] truncate">
                            {editPreviewUrl
                              ? `Nova foto: ${editFoto?.name}`
                              : 'Foto atual publicada'}
                          </p>
                          <p className="text-[var(--color-text-secondary)]">
                            {editPreviewUrl
                              ? 'Será enviada ao salvar alterações.'
                              : 'Selecione um arquivo acima para substituir.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {[
                        { label: 'Wi-Fi a bordo', checked: editWifi, set: setEditWifi },
                        {
                          label: 'Cartão na passagem',
                          checked: editCartaoPassagem,
                          set: setEditCartaoPassagem,
                        },
                        {
                          label: 'Cartão na lanchonete',
                          checked: editCartaoLanchonete,
                          set: setEditCartaoLanchonete,
                        },
                        { label: 'Serve janta', checked: editJanta, set: setEditJanta },
                        { label: 'Coletes salva-vidas', checked: editColetes, set: setEditColetes },
                        { label: 'Banheiro a bordo', checked: editBanheiro, set: setEditBanheiro },
                        { label: 'Camarote / poltronas', checked: editCamarote, set: setEditCamarote },
                      ].map((opt) => (
                        <label
                          key={opt.label}
                          className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-[var(--color-border)] text-sm cursor-pointer min-h-[44px]"
                        >
                          <input
                            type="checkbox"
                            checked={opt.checked}
                            onChange={(e) => opt.set(e.target.checked)}
                            className="w-4 h-4 accent-[var(--color-forest)] shrink-0"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="touch-target flex-1 rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold py-2.5"
                      >
                        {savingEdit ? 'Salvando...' : 'Salvar alterações'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="touch-target rounded-xl border border-[var(--color-border)] bg-white px-4 py-2.5 text-sm font-semibold"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {approvedVessels.length > 0 && rotas.length > 0 ? (
          <form
            onSubmit={handleCreateTrip}
            className="bg-white rounded-2xl border border-[var(--color-border)] p-4 space-y-3"
          >
            <div className="flex items-center gap-2">
              <CalendarPlus className="w-5 h-5 text-[var(--color-forest)] shrink-0" />
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Publicar novo horário de viagem
              </h2>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                Embarcação aprovada
              </label>
              <select
                value={tripVesselId}
                onChange={(e) => setTripVesselId(Number(e.target.value))}
                className="w-full max-w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-base"
              >
                {approvedVessels.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                Rota
              </label>
              <select
                value={tripRotaId}
                onChange={(e) => setTripRotaId(Number(e.target.value))}
                className="w-full max-w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-base"
              >
                {rotas.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.municipio_origem} → {r.municipio_destino} ({r.duracao_min} min)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                Data da partida
              </label>
              <input
                type="date"
                required
                value={tripData}
                onChange={(e) => setTripData(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Partida
                </label>
                <input
                  type="time"
                  required
                  value={tripPartida}
                  onChange={(e) => setTripPartida(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Chegada
                </label>
                <input
                  type="time"
                  required
                  value={tripChegada}
                  onChange={(e) => setTripChegada(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Preço informativo (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={tripPreco}
                  onChange={(e) => setTripPreco(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1">
                  Vagas totais
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={tripVagas}
                  onChange={(e) => setTripVagas(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-base"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingTrip}
              className="touch-target w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-water)] text-white text-sm font-semibold py-3"
            >
              <Clock className="w-4 h-4" />
              <span>{creatingTrip ? 'Publicando...' : 'Publicar viagem'}</span>
            </button>
          </form>
        ) : null}
      </main>
    </div>
  );
}
