import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Heart, MapPin, Star } from 'lucide-react';
import { resolveMediaUrl } from '../services/api';
import type { Viagem } from '../types/veleja';

interface TripCardProps {
  viagem: Viagem;
  isSaved: boolean;
  onToggleSave: (viagem: Viagem) => void;
  saving?: boolean;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

export function TripCard({ viagem, isSaved, onToggleSave, saving = false }: TripCardProps) {
  const isLowSeats = viagem.status === 'poucas_vagas';
  const isSoldOut = viagem.status === 'esgotado';

  return (
    <article className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] overflow-hidden shadow-sm">
      <div className="relative h-44 bg-[var(--color-sand)]">
        <img
          src={resolveMediaUrl(viagem.foto_url)}
          alt={viagem.embarcacao_nome}
          className="w-full h-full object-cover"
          loading="lazy"
        />

        {isLowSeats ? (
          <span className="absolute top-3 left-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[var(--color-terracotta)] text-white shadow-sm">
            Poucas vagas
          </span>
        ) : isSoldOut ? (
          <span className="absolute top-3 left-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[var(--color-text-primary)] text-white shadow-sm">
            Esgotado
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => onToggleSave(viagem)}
          disabled={saving}
          aria-label={isSaved ? 'Remover viagem salva' : 'Salvar viagem'}
          className={`touch-target absolute top-2.5 right-2.5 inline-flex items-center justify-center rounded-full border shadow-sm transition-colors ${
            isSaved
              ? 'bg-[var(--color-terracotta)] border-[var(--color-terracotta)] text-white'
              : 'bg-white/95 border-[var(--color-border)] text-[var(--color-text-primary)] hover:bg-white'
          }`}
        >
          <Heart className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`} />
        </button>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-[var(--color-text-primary)] leading-snug">
              {viagem.embarcacao_nome}
            </h3>
            <p className="text-sm text-[var(--color-text-secondary)]">
              {viagem.embarcacao_tipo}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--color-sand)] text-sm font-semibold text-[var(--color-text-primary)] shrink-0">
            <Star className="w-4 h-4 text-[var(--color-terracotta)] fill-current" />
            <span>{viagem.nota_media.toFixed(1)}</span>
            <span className="text-xs font-normal text-[var(--color-text-secondary)]">
              ({viagem.total_avaliacoes})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-base font-semibold text-[var(--color-text-primary)]">
          <span>{viagem.origem_municipio}</span>
          <ArrowRight className="w-4 h-4 text-[var(--color-water)] shrink-0" />
          <span>{viagem.destino_municipio}</span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl bg-[var(--color-sand)] p-3 text-center">
          <div>
            <span className="block text-[11px] uppercase tracking-wide text-[var(--color-text-secondary)]">
              Partida
            </span>
            <span className="text-base font-bold text-[var(--color-text-primary)]">
              {viagem.hora_partida}
            </span>
          </div>
          <div className="border-x border-[var(--color-border)]">
            <span className="block text-[11px] uppercase tracking-wide text-[var(--color-text-secondary)]">
              Chegada
            </span>
            <span className="text-base font-bold text-[var(--color-text-primary)]">
              {viagem.hora_chegada_estimada}
            </span>
          </div>
          <div>
            <span className="block text-[11px] uppercase tracking-wide text-[var(--color-text-secondary)]">
              Duração
            </span>
            <span className="inline-flex items-center justify-center gap-1 text-sm font-semibold text-[var(--color-water)]">
              <Clock className="w-3.5 h-3.5" />
              {formatDuration(viagem.duracao_min)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] min-w-0">
          <MapPin className="w-4 h-4 text-[var(--color-forest)] shrink-0" />
          <span className="truncate flex-1 min-w-0">{viagem.origem_porto}</span>
        </div>

        <div className="pt-1 flex items-center gap-2.5">
          <Link
            to={`/embarcacao/${viagem.embarcacao_id}`}
            className="touch-target flex-1 inline-flex items-center justify-center rounded-xl bg-[var(--color-forest)] hover:opacity-95 text-white text-sm font-semibold px-4 py-2.5 transition-opacity"
          >
            Ver perfil do barco
          </Link>

          <button
            type="button"
            onClick={() => onToggleSave(viagem)}
            disabled={saving}
            className={`touch-target inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
              isSaved
                ? 'border-[var(--color-terracotta)] bg-[var(--color-terracotta)]/10 text-[var(--color-terracotta)]'
                : 'border-[var(--color-border)] bg-white text-[var(--color-text-primary)] hover:bg-[var(--color-sand)]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            <span>{isSaved ? 'Salva' : 'Salvar'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
