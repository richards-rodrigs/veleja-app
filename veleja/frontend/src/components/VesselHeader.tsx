import { ArrowLeft, Compass, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { resolveMediaUrl } from '../services/api';
import type { EmbarcacaoDetalhe } from '../types/veleja';

interface VesselHeaderProps {
  embarcacao: EmbarcacaoDetalhe;
}

export function VesselHeader({ embarcacao }: VesselHeaderProps) {
  const navigate = useNavigate();

  return (
    <section className="bg-[var(--color-surface)] border-b border-[var(--color-border)]">
      <div className="relative h-56 sm:h-72 bg-[var(--color-forest)]">
        <img
          src={resolveMediaUrl(embarcacao.foto_url)}
          alt={embarcacao.nome}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/30" />

        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Voltar"
          className="touch-target absolute top-3 left-3 inline-flex items-center justify-center rounded-full bg-white/95 text-[var(--color-text-primary)] shadow-md hover:bg-white"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-sm text-xs font-medium">
              <Compass className="w-3.5 h-3.5" />
              {embarcacao.tipo}
            </span>
            <h1 className="text-2xl font-bold leading-tight mt-1">{embarcacao.nome}</h1>
          </div>

          <div className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-[var(--color-text-primary)] text-sm font-bold shadow">
            <Star className="w-4 h-4 text-[var(--color-terracotta)] fill-current" />
            <span>{embarcacao.nota_media.toFixed(1)}</span>
            <span className="text-xs font-normal text-[var(--color-text-secondary)]">
              ({embarcacao.total_avaliacoes})
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
