import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
  actionLabel?: string;
  actionTo?: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  elevated?: boolean;
}

export function Toast({ toast, onDismiss, elevated = false }: ToastProps) {
  if (!toast) return null;

  const isError = toast.type === 'error';
  const isInfo = toast.type === 'info';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live="polite"
      className={`fixed inset-x-4 z-50 max-w-xl mx-auto transition-all ${
        elevated ? 'bottom-24' : 'bottom-20'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-lg border ${
          isError
            ? 'bg-[var(--color-terracotta)] border-[var(--color-terracotta)] text-white'
            : isInfo
              ? 'bg-[var(--color-water)] border-[var(--color-water)] text-white'
              : 'bg-[var(--color-forest)] border-[var(--color-forest)] text-white'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isError || isInfo ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          )}
          <p className="text-sm font-medium leading-snug break-words">{toast.text}</p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {toast.actionLabel && toast.actionTo ? (
            <Link
              to={toast.actionTo}
              onClick={onDismiss}
              className="touch-target inline-flex items-center px-3 py-1.5 rounded-xl bg-white text-[var(--color-text-primary)] text-xs font-bold"
            >
              {toast.actionLabel}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar notificação"
            className="touch-target inline-flex items-center justify-center rounded-full hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
