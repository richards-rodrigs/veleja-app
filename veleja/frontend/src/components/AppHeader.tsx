import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Anchor, LogIn, User } from 'lucide-react';
import type { Usuario } from '../types/veleja';

interface AppHeaderProps {
  usuario: Usuario | null;
  subtitle?: string;
  children?: ReactNode;
}

export function AppHeader({ usuario, subtitle, children }: AppHeaderProps) {
  return (
    <header className="bg-[#1F4D3A]/88 backdrop-blur-md text-white px-4 pt-4 pb-5 shadow-sm border-b border-white/15">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/viagens"
            className="flex items-center gap-2.5 touch-target focus:outline-none"
            aria-label="Veleja início"
          >
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/15 border border-white/20">
              <Anchor className="w-5 h-5 text-white" />
            </span>
            <div>
              <span className="block text-xl font-bold tracking-tight leading-none">
                Veleja
              </span>
              {subtitle ? (
                <span className="block text-xs text-white/80 mt-0.5">{subtitle}</span>
              ) : (
                <span className="block text-xs text-white/80 mt-0.5">
                  Travessias fluviais no Pará
                </span>
              )}
            </div>
          </Link>

          <Link
            to="/login"
            className="touch-target inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/15 hover:bg-white/20 text-sm font-medium transition-colors"
          >
            {usuario ? (
              <>
                <User className="w-4 h-4 shrink-0" />
                <span className="max-w-[110px] truncate">{usuario.nome.split(' ')[0]}</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Entrar</span>
              </>
            )}
          </Link>
        </div>

        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </header>
  );
}
