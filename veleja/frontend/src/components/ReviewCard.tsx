import { Star, UserCheck } from 'lucide-react';
import type { Avaliacao } from '../types/veleja';

interface ReviewCardProps {
  avaliacao: Avaliacao;
}

function formatDateBr(isoDate: string): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ReviewCard({ avaliacao }: ReviewCardProps) {
  return (
    <article className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[var(--color-sand)] flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4 text-[var(--color-forest)]" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">
              {avaliacao.autor_nome}
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {formatDateBr(avaliacao.criado_em)}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-0.5 shrink-0" aria-label={`Nota ${avaliacao.nota} de 5`}>
          {Array.from({ length: 5 }).map((_, idx) => (
            <Star
              key={idx}
              className={`w-4 h-4 ${
                idx < avaliacao.nota
                  ? 'text-[var(--color-terracotta)] fill-current'
                  : 'text-[var(--color-border)]'
              }`}
            />
          ))}
        </div>
      </div>

      <p className="text-sm text-[var(--color-text-primary)] leading-relaxed">
        {avaliacao.comentario}
      </p>
    </article>
  );
}
