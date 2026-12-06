import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../services/api';
import type { Viagem } from '../types/veleja';

export type ToggleSaveResult = 'saved' | 'removed' | 'auth_required' | 'error';

export function useSavedTrips(isAuthenticated: boolean) {
  const [savedTrips, setSavedTrips] = useState<Viagem[]>([]);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);

  const refreshSavedTrips = useCallback(async () => {
    if (!isAuthenticated) {
      setSavedTrips([]);
      setSavedIds(new Set());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const list = await api.listarMinhasViagens();
      setSavedTrips(list);
      setSavedIds(new Set(list.map((v) => v.id)));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSavedTrips([]);
        setSavedIds(new Set());
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshSavedTrips();
  }, [refreshSavedTrips]);

  const toggleSaveTrip = useCallback(
    async (trip: Viagem): Promise<ToggleSaveResult> => {
      if (!isAuthenticated) {
        return 'auth_required';
      }

      const currentlySaved = savedIds.has(trip.id);

      try {
        if (currentlySaved) {
          await api.removerViagemSalva(trip.id);
          setSavedIds((prev) => {
            const next = new Set(prev);
            next.delete(trip.id);
            return next;
          });
          setSavedTrips((prev) => prev.filter((item) => item.id !== trip.id));
          return 'removed';
        }

        await api.salvarViagem(trip.id);
        setSavedIds((prev) => new Set(prev).add(trip.id));
        setSavedTrips((prev) => [
          { ...trip, salva: true },
          ...prev.filter((i) => i.id !== trip.id),
        ]);
        return 'saved';
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return 'auth_required';
        }
        return 'error';
      }
    },
    [isAuthenticated, savedIds],
  );

  return {
    savedTrips,
    savedIds,
    loading,
    isTripSaved: (id: number) => savedIds.has(id),
    toggleSaveTrip,
    refreshSavedTrips,
  };
}
