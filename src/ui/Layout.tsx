import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { DumbbellIcon } from './icons';
import { phraseOfTheDay } from './phrases';
import { useToday } from './useToday';

const tab = ({ isActive }: { isActive: boolean }) =>
  `flex h-full flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'font-semibold text-accent' : 'text-muted'}`;

/** Telas principais com a barra inferior: Início, Registrar (halter em destaque) e Fichas. */
export function Layout() {
  const navigate = useNavigate();
  const today = useToday();
  const registering = useLocation().pathname.startsWith('/registrar');

  return (
    <>
      <Outlet />

      <nav
        aria-label="Seções"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid h-16 max-w-md grid-cols-3">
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
              className="absolute inset-x-0 -top-5 flex flex-col items-center gap-0.5 text-xs font-semibold text-accent"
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
