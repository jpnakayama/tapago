import type { ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSyncState } from '../data/syncManager';
import { setDemo, useDemo } from '../lib/demo';
import { useTheme } from '../lib/theme';
import { ChartIcon, DumbbellIcon, GearIcon, HomeIcon, ListIcon } from './icons';
import { phraseOfTheDay } from './phrases';
import { useToday } from './useToday';

/** A barra muda com o tema: faixa reta na Arena, pílula escura flutuante na Rotina. */
const NAV = {
  arena: {
    wrap: 'border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]',
    bar: '',
    on: 'font-semibold text-accent',
    off: 'text-muted',
    phrase: 'text-accent',
  },
  rotina: {
    wrap: 'px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
    bar: 'rounded-3xl bg-ink',
    on: 'font-semibold text-bg',
    off: 'text-bg/60',
    phrase: 'text-bg',
  },
} as const;

/** Telas principais com a barra inferior: duas abas, o botão de registrar e mais duas abas. */
export function Layout() {
  const navigate = useNavigate();
  const today = useToday();
  const demo = useDemo();
  const nav = NAV[useTheme()];
  const syncFailed = useSyncState().status === 'error';
  const registering = useLocation().pathname.startsWith('/registrar');

  const tab = (to: string, label: string, icon: ReactNode, alert = false) => (
    <li>
      <NavLink
        to={to}
        end={to === '/'}
        className={({ isActive }) =>
          `relative flex h-full flex-col items-center justify-center gap-0.5 text-[0.6875rem] ${isActive ? nav.on : nav.off}`
        }
      >
        <span className="relative">
          {icon}
          {alert && <span className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-danger" />}
        </span>
        {label}
        {alert && <span className="sr-only"> (falha ao sincronizar)</span>}
      </NavLink>
    </li>
  );

  return (
    <>
      {demo && (
        <p className="sticky top-0 z-10 flex items-center justify-center gap-3 bg-accent px-4 py-1.5 text-xs font-semibold text-bg">
          Demonstração · dados fictícios de 2026
          <button type="button" onClick={() => setDemo(false)} className="underline">
            Sair
          </button>
        </p>
      )}
      <Outlet />

      <nav aria-label="Seções" className={`fixed inset-x-0 bottom-0 z-10 ${nav.wrap}`}>
        <ul className={`mx-auto grid h-16 max-w-md grid-cols-5 ${nav.bar}`}>
          {tab('/', 'Início', <HomeIcon />)}
          {tab('/estatisticas', 'Estatísticas', <ChartIcon />)}
          <li className="relative">
            <button
              type="button"
              onClick={() => navigate('/registrar')}
              aria-label="Registrar treino"
              aria-current={registering ? 'page' : undefined}
              className={`absolute inset-x-0 -top-5 flex flex-col items-center gap-0.5 text-[0.6875rem] font-semibold ${nav.phrase}`}
            >
              <span className="grid size-14 place-items-center rounded-full bg-accent text-bg shadow-lg ring-4 ring-bg">
                <DumbbellIcon />
              </span>
              <span className="max-w-full truncate">{phraseOfTheDay(today)}</span>
            </button>
          </li>
          {tab('/fichas', 'Fichas', <ListIcon />)}
          {tab('/config', 'Ajustes', <GearIcon />, syncFailed)}
        </ul>
      </nav>
    </>
  );
}
