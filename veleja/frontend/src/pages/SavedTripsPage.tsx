import { Link } from 'react-router-dom';
import { Heart, LogIn } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { TripCard } from '../components/TripCard';
import type { Usuario, Viagem } from '../types/veleja';

interface SavedTripsPageProps {
  usuario: Usuario | null;
  savedTrips: Viagem[];
  loading: boolean;
  isTripSaved: (id: number) => boolean;
  onToggleSave: (viagem: Viagem) => Promise<void>;
}

export function SavedTripsPage({
  usuario,
  savedTrips,
  loading,
  isTripSaved,
  onToggleSave,
}: SavedTripsPageProps) {
  return (
    <div className="min-h-[100dvh] pb-24 bg-[var(--color-sand)]">
      <AppHeader usuario={usuario} subtitle="Suas viagens salvas" />

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold text-[var(--color-text-primary)]">
            Viagens salvas
          </h1>
          <span className="text-xs text-[var(--color-text-secondary)] shrink-0">
            Lista informativa (sem reserva)
          </span>
        </div>

        {!usuario ? (
          <div className="p-6 rounded-2xl bg-white border border-[var(--color-border)] text-center space-y-3">
            <LogIn className="w-9 h-9 text-[var(--color-forest)] mx-auto" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Entre para acessar suas viagens salvas
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Suas viagens favoritas ficam vinculadas à sua conta no servidor para consulta
              rápida a qualquer momento.
            </p>
            <Link
              to="/login"
              className="touch-target inline-flex items-center justify-center rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold px-5 py-2.5"
            >
              Entrar na conta
            </Link>
          </div>
        ) : loading ? (
          <div className="h-52 rounded-2xl bg-white border border-[var(--color-border)] animate-pulse" />
        ) : savedTrips.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-[var(--color-border)] text-center space-y-3">
            <Heart className="w-9 h-9 text-[var(--color-terracotta)] mx-auto" />
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              Você ainda não salvou viagens
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Explore as travessias disponíveis e toque em Salvar para acompanhar horários.
            </p>
            <Link
              to="/viagens"
              className="touch-target inline-flex items-center justify-center rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold px-5 py-2.5"
            >
              Explorar viagens
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {savedTrips.map((viagem) => (
              <TripCard
                key={viagem.id}
                viagem={viagem}
                isSaved={isTripSaved(viagem.id)}
                onToggleSave={onToggleSave}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
