import { Link, useLocation } from 'react-router-dom';
import { Compass, Heart, ShieldCheck, Ship, User } from 'lucide-react';
import type { Usuario } from '../types/veleja';

interface BottomNavigationProps {
  usuario: Usuario | null;
  savedCount: number;
}

export function BottomNavigation({ usuario, savedCount }: BottomNavigationProps) {
  const { pathname } = useLocation();

  const items = [
    {
      to: '/viagens',
      label: 'Viagens',
      icon: Compass,
      active: pathname === '/viagens' || pathname === '/',
    },
    {
      to: '/minhas-viagens',
      label: savedCount > 0 ? `Salvas (${savedCount})` : 'Salvas',
      icon: Heart,
      active: pathname === '/minhas-viagens',
    },
  ];

  if (usuario?.perfil === 'embarcacao') {
    items.push({
      to: '/operador',
      label: 'Operador',
      icon: Ship,
      active: pathname === '/operador',
    });
  } else if (usuario?.perfil === 'admin') {
    items.push({
      to: '/admin',
      label: 'Admin',
      icon: ShieldCheck,
      active: pathname === '/admin',
    });
  } else {
    items.push({
      to: '/login',
      label: usuario ? 'Conta' : 'Entrar',
      icon: User,
      active: pathname === '/login',
    });
  }

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-30 bg-[var(--color-surface)] border-t border-[var(--color-border)] px-2 pt-1.5 safe-area-bottom"
      aria-label="Navegação principal"
    >
      <div className="max-w-xl mx-auto grid grid-cols-3 gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`touch-target flex flex-col items-center justify-center rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                item.active
                  ? 'text-[var(--color-forest)] bg-[var(--color-sand)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
