import { Link } from 'react-router-dom';
import { formatDateKey } from '../../lib/date';
import { MODE_BADGE } from '../modes';
import { useRegisterDate } from './useRegisterDate';

const OPTIONS = [
  { mode: 'strength', to: '/registrar/musculacao', title: 'Musculação', hint: 'Escolha uma das suas fichas', icon: '◆' },
  { mode: 'free', to: '/livre', title: 'Treino livre', hint: 'Circuito com timer', icon: '◷' },
  { mode: 'cardio', to: '/registrar/cardio', title: 'Cardio', hint: 'Corrida, caminhada ou bike', icon: '♥' },
] as const;

/** Página "Registrar treino": escolha da modalidade. Com `?data=`, registra naquele dia. */
export function RegisterPage() {
  const { date, today, query } = useRegisterDate();

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4 pb-32">
      <header>
        <h1 className="text-2xl font-bold">Registrar treino</h1>
        <p className="text-sm text-muted first-letter:uppercase">
          {date === today ? 'O que você treinou hoje?' : formatDateKey(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </header>

      <ul className="flex flex-col gap-3">
        {OPTIONS.map((option) => (
          <li key={option.mode}>
            <Link to={option.to + query} className="flex items-center gap-4 rounded-3xl border border-line bg-surface p-5">
              <span aria-hidden className={`grid size-14 shrink-0 place-items-center rounded-2xl text-2xl ${MODE_BADGE[option.mode]}`}>
                {option.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-semibold">{option.title}</span>
                <span className="text-sm text-muted">{option.hint}</span>
              </span>
              <span aria-hidden className="text-xl text-muted">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
