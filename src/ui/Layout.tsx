import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../lib/theme';
import { DumbbellIcon } from './icons';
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

/** Telas principais com a barra inferior: Início, Registrar (halter em destaque) e Fichas. */
export function Layout() {
  const navigate = useNavigate();
  const today = useToday();
  const nav = NAV[useTheme()];
  const registering = useLocation().pathname.startsWith('/registrar');
  const tab = ({ isActive }: { isActive: boolean }) =>
    `flex h-full flex-col items-center justify-center gap-0.5 text-xs ${isActive ? nav.on : nav.off}`;

  return (
    <>
      <Outlet />

      <nav aria-label="Seções" className={`fixed inset-x-0 bottom-0 z-10 ${nav.wrap}`}>
        <ul className={`mx-auto grid h-16 max-w-md grid-cols-3 ${nav.bar}`}>
          <li>
            <NavLink to="/" end className={tab}>
              <span aria-hidden className="text-lg leading-none">
                ▦
              </span>
              Início
            </NavLink>
          </li>
          <li className="relative">
            <button
              type="button"
              onClick={() => navigate('/registrar')}
              aria-label="Registrar treino"
              aria-current={registering ? 'page' : undefined}
              className={`absolute inset-x-0 -top-5 flex flex-col items-center gap-0.5 text-xs font-semibold ${nav.phrase}`}
            >
              <span className="grid size-14 place-items-center rounded-full bg-accent text-bg shadow-lg ring-4 ring-bg">
                <DumbbellIcon />
              </span>
              <span className="max-w-full truncate px-1">{phraseOfTheDay(today)}</span>
            </button>
          </li>
          <li>
            <NavLink to="/fichas" className={tab}>
              <span aria-hidden className="text-lg leading-none">
                ☰
              </span>
              Fichas
            </NavLink>
          </li>
        </ul>
      </nav>
    </>
  );
}
