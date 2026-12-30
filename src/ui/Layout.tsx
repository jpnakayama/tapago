import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { phraseOfTheDay } from './phrases';
import { useToday } from './useToday';

const tab = ({ isActive }: { isActive: boolean }) =>
  `flex h-full flex-col items-center justify-center gap-0.5 text-xs ${isActive ? 'font-semibold text-accent' : 'text-muted'}`;

function Dumbbell() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className="size-8" fill="currentColor">
      <rect x="2" y="12" width="3.5" height="8" rx="1.2" />
      <rect x="6.5" y="8" width="4.5" height="16" rx="1.5" />
      <rect x="11" y="14.25" width="10" height="3.5" />
      <rect x="21" y="8" width="4.5" height="16" rx="1.5" />
      <rect x="26.5" y="12" width="3.5" height="8" rx="1.2" />
    </svg>
  );
}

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
                <Dumbbell />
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
