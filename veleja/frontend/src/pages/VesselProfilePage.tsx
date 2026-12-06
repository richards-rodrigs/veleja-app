import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Anchor,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  MapPin,
  Shield,
  Star,
  Users,
  XCircle,
} from 'lucide-react';
import { AmenityCard } from '../components/AmenityCard';
import { BookingFooter } from '../components/BookingFooter';
import { BookingModal } from '../components/BookingModal';
import { ReviewCard } from '../components/ReviewCard';
import { VesselHeader } from '../components/VesselHeader';
import { VesselTabs, type VesselTabKey } from '../components/VesselTabs';
import { api } from '../services/api';
import type { EmbarcacaoDetalhe, Viagem } from '../types/veleja';

interface VesselProfilePageProps {
  isTripSaved: (id: number) => boolean;
  onToggleSave: (viagem: Viagem) => Promise<void>;
}

export function VesselProfilePage({
  isTripSaved,
  onToggleSave,
}: VesselProfilePageProps) {
  const { id } = useParams<{ id: string }>();
  const [embarcacao, setEmbarcacao] = useState<EmbarcacaoDetalhe | null>(null);
  const [activeTab, setActiveTab] = useState<VesselTabKey>('sobre');
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setActiveTab('sobre');
    setModalOpen(false);
    async function load() {
      const numericId = Number(id);
      if (!id || !Number.isInteger(numericId) || numericId <= 0) {
        if (active) {
          setEmbarcacao(null);
          setError('Embarcação não encontrada.');
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await api.obterEmbarcacao(numericId);
        if (active) {
          setEmbarcacao(data);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Embarcação não encontrada.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-sand)] p-4 space-y-4">
        <div className="h-56 rounded-2xl bg-white border border-[var(--color-border)] animate-pulse" />
        <div className="h-40 rounded-2xl bg-white border border-[var(--color-border)] animate-pulse" />
      </div>
    );
  }

  if (error || !embarcacao) {
    return (
      <div className="min-h-[100dvh] bg-[var(--color-sand)] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[var(--color-border)] p-6 text-center space-y-3 max-w-sm w-full">
          <p className="text-base font-bold text-[var(--color-text-primary)]">
            {error || 'Embarcação não encontrada'}
          </p>
          <Link
            to="/viagens"
            className="touch-target inline-flex items-center justify-center rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold px-4 py-2.5"
          >
            Voltar para viagens
          </Link>
        </div>
      </div>
    );
  }

  const boardExpectations = embarcacao.comodidades;

  return (
    <div className="min-h-[100dvh] pb-32 bg-[var(--color-sand)]">
      <VesselHeader embarcacao={embarcacao} />

      <VesselTabs
        activeTab={activeTab}
        onChange={setActiveTab}
        reviewsCount={embarcacao.total_avaliacoes}
      />

      <main className="max-w-xl mx-auto px-4 pt-5 space-y-5">
        {activeTab === 'sobre' && (
          <>
            <section className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Sobre a embarcação
              </h2>
              <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">
                {embarcacao.descricao || 'Informações detalhadas da embarcação.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-xl bg-[var(--color-sand)] flex items-center gap-2.5">
                  <Anchor className="w-4 h-4 text-[var(--color-forest)] shrink-0" />
                  <div className="min-w-0">
                    <span className="block text-[11px] text-[var(--color-text-secondary)]">
                      Piloto / Comandante
                    </span>
                    <span className="block text-xs font-semibold text-[var(--color-text-primary)] truncate">
                      {embarcacao.nome_piloto}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--color-sand)] flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-[var(--color-water)] shrink-0" />
                  <div>
                    <span className="block text-[11px] text-[var(--color-text-secondary)]">
                      Capacidade
                    </span>
                    <span className="block text-xs font-semibold text-[var(--color-text-primary)]">
                      {embarcacao.capacidade} passageiros
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                O que esperar a bordo
              </h2>
              {boardExpectations.length === 0 ? (
                <p className="text-sm text-[var(--color-text-secondary)] bg-white rounded-xl border border-[var(--color-border)] p-4">
                  Nenhuma comodidade adicional informada.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {boardExpectations.map((item) => (
                    <AmenityCard
                      key={item.id}
                      titulo={item.titulo}
                      detalhe={item.detalhe}
                      icone={item.icone}
                      chave={item.chave}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'estrutura' && (
          <section className="space-y-3">
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                Estrutura e Segurança
              </h2>

              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2 py-2 border-b border-[var(--color-border)]">
                  <span className="flex items-center gap-2 text-[var(--color-text-primary)]">
                    <Shield className="w-4 h-4 text-[var(--color-forest)] shrink-0" />
                    Coletes salva-vidas
                  </span>
                  <span className="font-semibold text-[var(--color-forest)] text-right">
                    {embarcacao.tem_coletes ? 'Para todos os passageiros' : 'Sob consulta'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 py-2 border-b border-[var(--color-border)]">
                  <span className="text-[var(--color-text-primary)]">Banheiros a bordo</span>
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {embarcacao.tem_banheiro ? 'Sim' : 'Não'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 py-2 border-b border-[var(--color-border)]">
                  <span className="text-[var(--color-text-primary)]">Camarote / Assentos</span>
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {embarcacao.tem_camarote ? 'Disponível' : 'Convés padrão'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 py-2">
                  <span className="text-[var(--color-text-primary)]">Lotação máxima</span>
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {embarcacao.capacidade} lugares
                  </span>
                </div>
              </div>
            </div>

            {embarcacao.viagens.length > 0 && (
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
                <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                  Terminais de embarque
                </h3>
                {embarcacao.viagens.slice(0, 2).map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--color-sand)]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
                        {v.origem_porto}
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {v.origem_municipio} → {v.destino_municipio}
                      </p>
                    </div>
                    {v.origem_mapa_url ? (
                      <a
                        href={v.origem_mapa_url}
                        target="_blank"
                        rel="noreferrer"
                        className="touch-target inline-flex items-center justify-center gap-1 px-2 text-xs font-semibold text-[var(--color-water)] shrink-0"
                      >
                        <MapPin className="w-4 h-4" />
                        <span>Mapa</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'comodidades' && (
          <section className="space-y-4">
            <div className="space-y-2.5">
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                O que esperar a bordo
              </h2>
              {boardExpectations.length === 0 ? (
                <p className="text-sm text-[var(--color-text-secondary)] bg-white rounded-xl border border-[var(--color-border)] p-4">
                  Nenhuma comodidade adicional informada.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {boardExpectations.map((item) => (
                    <AmenityCard
                      key={item.id}
                      titulo={item.titulo}
                      detalhe={item.detalhe}
                      icone={item.icone}
                      chave={item.chave}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-4 space-y-3">
              <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                Pagamentos e Alimentação
              </h3>
              <ul className="space-y-2.5 text-sm">
                {[
                  {
                    label: 'Wi-Fi a bordo',
                    ok: embarcacao.tem_wifi,
                  },
                  {
                    label: 'Aceita cartão na passagem',
                    ok: embarcacao.aceita_cartao_passagem,
                  },
                  {
                    label: 'Aceita cartão na lanchonete',
                    ok: embarcacao.aceita_cartao_lanchonete,
                  },
                  {
                    label: 'Serve jantar a bordo',
                    ok: embarcacao.serve_janta,
                  },
                ].map((item) => (
                  <li key={item.label} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[var(--color-text-primary)]">
                      <CreditCard className="w-4 h-4 text-[var(--color-water)] shrink-0" />
                      {item.label}
                    </span>
                    {item.ok ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-forest)] shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Sim
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text-secondary)] shrink-0">
                        <XCircle className="w-4 h-4" />
                        Não
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {activeTab === 'avaliacoes' && (
          <section className="space-y-3">
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[var(--color-text-secondary)]">Média geral</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-2xl font-bold text-[var(--color-text-primary)]">
                    {embarcacao.nota_media.toFixed(1)}
                  </span>
                  <Star className="w-5 h-5 text-[var(--color-terracotta)] fill-current" />
                </div>
              </div>
              <span className="text-sm font-medium text-[var(--color-text-secondary)] text-right">
                {embarcacao.total_avaliacoes} avaliações verificadas
              </span>
            </div>

            {embarcacao.avaliacoes.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)] text-center py-6">
                Ainda não há avaliações registradas para esta embarcação.
              </p>
            ) : (
              <div className="space-y-3">
                {embarcacao.avaliacoes.map((av) => (
                  <ReviewCard key={av.id} avaliacao={av} />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <BookingFooter
        preco={embarcacao.menor_preco}
        onOpenModal={() => setModalOpen(true)}
      />

      <BookingModal
        open={modalOpen}
        vesselName={embarcacao.nome}
        viagens={embarcacao.viagens}
        isTripSaved={isTripSaved}
        onToggleSave={(v) => {
          void onToggleSave(v);
        }}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
