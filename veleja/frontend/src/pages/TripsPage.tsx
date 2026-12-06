import { useEffect, useState } from 'react';
import { Compass, RefreshCw } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { SearchBar } from '../components/SearchBar';
import { TripCard } from '../components/TripCard';
import { api } from '../services/api';
import type { Usuario, Viagem } from '../types/veleja';

interface TripsPageProps {
  usuario: Usuario | null;
  savedLoading: boolean;
  isTripSaved: (id: number) => boolean;
  onToggleSave: (viagem: Viagem) => Promise<void>;
}

const DESTINOS_RAPIDOS = ['Todos', 'Barcarena', 'Soure', 'Camará', 'Salvaterra'];

export function TripsPage({
  usuario,
  savedLoading,
  isTripSaved,
  onToggleSave,
}: TripsPageProps) {
  const [search, setSearch] = useState('');
  const [viagens, setViagens] = useState<Viagem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.listarViagens(search);
        if (active) {
          setViagens(data);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Erro ao carregar viagens.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, reloadTick, usuario?.id]);

  async function handleSave(viagem: Viagem) {
    setSavingId(viagem.id);
    try {
      await onToggleSave(viagem);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="min-h-[100dvh] pb-24 bg-[var(--color-sand)]">
      <AppHeader usuario={usuario}>
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Para onde você vai?"
        />
      </AppHeader>

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {DESTINOS_RAPIDOS.map((dest) => {
            const isSelected =
              (dest === 'Todos' && search.trim() === '') ||
              search.trim().toLowerCase() === dest.toLowerCase();
            return (
              <button
                key={dest}
                type="button"
                onClick={() => setSearch(dest === 'Todos' ? '' : dest)}
                className={`touch-target shrink-0 px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
                  isSelected
                    ? 'bg-[var(--color-forest)] border-[var(--color-forest)] text-white'
                    : 'bg-white border-[var(--color-border)] text-[var(--color-text-primary)] hover:bg-[var(--color-sand)]'
                }`}
              >
                {dest}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
            Viagens disponíveis
          </h2>
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            {viagens.length} {viagens.length === 1 ? 'opção' : 'opções'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-4" aria-busy="true">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="h-72 rounded-2xl bg-white border border-[var(--color-border)] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-white border border-[var(--color-border)] text-center space-y-3">
            <p className="text-sm text-[var(--color-terracotta)] font-medium">{error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="touch-target inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-forest)] text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Tentar novamente</span>
            </button>
          </div>
        ) : viagens.length === 0 ? (
          <div className="p-8 rounded-2xl bg-white border border-[var(--color-border)] text-center space-y-2">
            <Compass className="w-8 h-8 text-[var(--color-water)] mx-auto" />
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              Nenhuma viagem encontrada
            </h3>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Tente buscar por outro município ou porto como Barcarena, Soure ou Camará.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {viagens.map((viagem) => (
              <TripCard
                key={viagem.id}
                viagem={viagem}
                isSaved={
                  Boolean(usuario) &&
                  (savedLoading ? viagem.salva : isTripSaved(viagem.id))
                }
                onToggleSave={handleSave}
                saving={savingId === viagem.id}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
