import { useEffect } from 'react';
import { ArrowRight, ExternalLink, Heart, Info, MapPin, X } from 'lucide-react';
import type { Viagem } from '../types/veleja';
import { formatCurrencyBrl } from './BookingFooter';

interface BookingModalProps {
  open: boolean;
  vesselName: string;
  viagens: Viagem[];
  isTripSaved: (id: number) => boolean;
  onToggleSave: (viagem: Viagem) => void;
  onClose: () => void;
}

export function BookingModal({
  open,
  vesselName,
  viagens,
  isTripSaved,
  onToggleSave,
  onClose,
}: BookingModalProps) {
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-horarios-title"
      onClick={onClose}
    >
      <div
        className="bg-[var(--color-surface)] w-full max-w-xl rounded-t-3xl sm:rounded-2xl max-h-[85dvh] flex flex-col overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <div>
            <h2
              id="modal-horarios-title"
              className="text-lg font-bold text-[var(--color-text-primary)]"
            >
              Horários — {vesselName}
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Consulta informativa de saídas e disponibilidade no porto
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar horários"
            className="touch-target inline-flex items-center justify-center rounded-full hover:bg-[var(--color-sand)] text-[var(--color-text-primary)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--color-sand)] border border-[var(--color-border)] text-xs text-[var(--color-text-primary)]">
            <Info className="w-4 h-4 text-[var(--color-water)] shrink-0 mt-0.5" />
            <p>
              Os horários e valores são informativos. Salve a viagem para acompanhar no seu
              roteiro e adquira o bilhete diretamente no terminal de embarque.
            </p>
          </div>

          {viagens.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)] text-center py-6">
              Nenhum horário programado no momento para esta embarcação.
            </p>
          ) : (
            viagens.map((viagem) => {
              const saved = isTripSaved(viagem.id);
              return (
                <div
                  key={viagem.id}
                  className="p-4 rounded-2xl border border-[var(--color-border)] bg-white space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-[var(--color-text-primary)]">
                      <span>{viagem.origem_municipio}</span>
                      <ArrowRight className="w-4 h-4 text-[var(--color-water)]" />
                      <span>{viagem.destino_municipio}</span>
                    </div>

                    {viagem.status === 'poucas_vagas' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--color-terracotta)] text-white">
                        Poucas vagas
                      </span>
                    ) : viagem.status === 'esgotado' ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--color-text-primary)] text-white">
                        Esgotado
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--color-water)]/15 text-[var(--color-water)]">
                        Disponível
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-bold text-[var(--color-text-primary)]">
                        {viagem.hora_partida}
                      </span>{' '}
                      <span className="text-[var(--color-text-secondary)]">
                        → {viagem.hora_chegada_estimada} ({viagem.duracao_min} min)
                      </span>
                    </div>
                    <span className="font-bold text-[var(--color-forest)]">
                      {formatCurrencyBrl(viagem.preco_informativo)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-text-secondary)] min-w-0">
                    <span className="inline-flex items-center gap-1 truncate flex-1 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-[var(--color-forest)] shrink-0" />
                      <span className="truncate">{viagem.origem_porto}</span>
                    </span>

                    {viagem.origem_mapa_url ? (
                      <a
                        href={viagem.origem_mapa_url}
                        target="_blank"
                        rel="noreferrer"
                        className="touch-target inline-flex items-center justify-center gap-1 px-2 text-[var(--color-water)] font-medium shrink-0 hover:underline"
                      >
                        <span>Mapa</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-[var(--color-text-secondary)]">
                      Data: {new Date(`${viagem.data_partida}T00:00:00`).toLocaleDateString('pt-BR')} •{' '}
                      {viagem.vagas_disponiveis} de {viagem.vagas_totais} vagas
                    </span>

                    <button
                      type="button"
                      onClick={() => onToggleSave(viagem)}
                      className={`touch-target inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                        saved
                          ? 'border-[var(--color-terracotta)] bg-[var(--color-terracotta)] text-white'
                          : 'border-[var(--color-forest)] text-[var(--color-forest)] hover:bg-[var(--color-sand)]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
                      <span>{saved ? 'Salva' : 'Salvar viagem'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
