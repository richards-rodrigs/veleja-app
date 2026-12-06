import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BottomNavigation } from './components/BottomNavigation';
import { Toast, type ToastMessage } from './components/Toast';
import { useSavedTrips } from './hooks/useSavedTrips';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { LoginPage } from './pages/LoginPage';
import { SavedTripsPage } from './pages/SavedTripsPage';
import { TripsPage } from './pages/TripsPage';
import { VesselDashboardPage } from './pages/VesselDashboardPage';
import { VesselProfilePage } from './pages/VesselProfilePage';
import { api } from './services/api';
import type { Usuario, Viagem } from './types/veleja';

function AppShell() {
  const { pathname } = useLocation();
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (msg: Omit<ToastMessage, 'id'>) => {
      const id = Date.now();
      setToast({ id, ...msg });
      window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, 4200);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    api
      .me()
      .then((res) => {
        if (active) setUsuario(res.usuario);
      })
      .catch(() => {
        if (active) setUsuario(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const {
    savedTrips,
    savedIds,
    loading: savedLoading,
    isTripSaved,
    toggleSaveTrip,
    refreshSavedTrips,
  } = useSavedTrips(Boolean(usuario));

  const handleToggleSave = useCallback(
    async (viagem: Viagem) => {
      const outcome = await toggleSaveTrip(viagem);
      if (outcome === 'saved') {
        showToast({
          type: 'success',
          text: `Viagem de ${viagem.embarcacao_nome} salva na sua lista.`,
        });
      } else if (outcome === 'removed') {
        showToast({
          type: 'info',
          text: `Viagem de ${viagem.embarcacao_nome} removida da sua lista.`,
        });
      } else if (outcome === 'auth_required') {
        showToast({
          type: 'info',
          text: 'Entre na sua conta para salvar viagens.',
          actionLabel: 'Entrar',
          actionTo: '/login',
        });
      } else {
        showToast({
          type: 'error',
          text: 'Não foi possível atualizar sua lista de viagens.',
        });
      }
    },
    [showToast, toggleSaveTrip],
  );

  function handleAuthChange(nextUser: Usuario | null) {
    setUsuario(nextUser);
    void refreshSavedTrips();
  }

  const hideBottomNav = pathname.startsWith('/embarcacao/');

  return (
    <>
      <Routes>
        <Route path="/" element={<Navigate to="/viagens" replace />} />
        <Route
          path="/viagens"
          element={
            <TripsPage
              usuario={usuario}
              savedLoading={savedLoading}
              isTripSaved={isTripSaved}
              onToggleSave={handleToggleSave}
            />
          }
        />
        <Route
          path="/embarcacao/:id"
          element={
            <VesselProfilePage
              isTripSaved={isTripSaved}
              onToggleSave={handleToggleSave}
            />
          }
        />
        <Route
          path="/minhas-viagens"
          element={
            <SavedTripsPage
              usuario={usuario}
              savedTrips={savedTrips}
              loading={savedLoading}
              isTripSaved={isTripSaved}
              onToggleSave={handleToggleSave}
            />
          }
        />
        <Route
          path="/operador"
          element={<VesselDashboardPage usuario={usuario} onNotify={showToast} />}
        />
        <Route
          path="/admin"
          element={<AdminDashboardPage usuario={usuario} onNotify={showToast} />}
        />
        <Route
          path="/login"
          element={
            <LoginPage
              usuario={usuario}
              onAuthChange={handleAuthChange}
              onNotify={showToast}
            />
          }
        />
        <Route path="*" element={<Navigate to="/viagens" replace />} />
      </Routes>

      <Toast
        toast={toast}
        onDismiss={() => setToast(null)}
        elevated={hideBottomNav}
      />

      {!hideBottomNav ? (
        <BottomNavigation usuario={usuario} savedCount={savedIds.size} />
      ) : null}
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;
