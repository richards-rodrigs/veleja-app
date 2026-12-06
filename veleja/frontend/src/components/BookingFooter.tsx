import { CalendarClock } from 'lucide-react';

interface BookingFooterProps {
  preco: number;
  onOpenModal: () => void;
}

export function formatCurrencyBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function BookingFooter({ preco, onOpenModal }: BookingFooterProps) {
  const formatted = preco > 0 ? formatCurrencyBrl(preco) : 'Sob consulta';

  return (
    <footer className="fixed bottom-0 inset-x-0 z-30 bg-[var(--color-surface)] border-t border-[var(--color-border)] shadow-lg px-4 pt-3 safe-area-bottom">
      <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
        <div>
          <span className="block text-xs text-[var(--color-text-secondary)]">
            Valor informativo
          </span>
          <p className="text-base font-bold text-[var(--color-text-primary)]">
            {preco > 0 ? `A partir de ${formatted} por pessoa` : 'Consulte os horários'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenModal}
          className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-forest)] hover:opacity-95 text-white text-sm font-semibold px-5 py-3 shrink-0 shadow-sm"
        >
          <CalendarClock className="w-4 h-4" />
          <span>Ver horários</span>
        </button>
      </div>
    </footer>
  );
}
