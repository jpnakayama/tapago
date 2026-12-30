import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { WorkoutMode } from '../../domain/schema';
import { formatDateKey } from '../../lib/date';
import { DumbbellIcon, HeartbeatIcon, StopwatchIcon } from '../icons';
import { useRegisterDate } from './useRegisterDate';

const OPTIONS: { mode: WorkoutMode; to: string; title: string; hint: string; icon: ReactNode; card: string; tone: string }[] = [
  {
    mode: 'strength',
    to: '/registrar/musculacao',
    title: 'Musculação',
    hint: 'Escolha uma das suas fichas',
    icon: <DumbbellIcon className="size-10" />,
    card: 'bg-strength/15',
    tone: 'text-strength',
  },
  {
    mode: 'free',
    to: '/livre',
    title: 'Treino livre',
    hint: 'Circuito com timer',
    icon: <StopwatchIcon className="size-10" />,
    card: 'bg-free/15',
    tone: 'text-free',
  },
  {
    mode: 'cardio',
    to: '/registrar/cardio',
    title: 'Cardio',
    hint: 'Corrida, caminhada ou bike',
    icon: <HeartbeatIcon className="size-10" />,
    card: 'bg-cardio/15',
    tone: 'text-cardio',
  },
];

/**
 * Página "Registrar treino": três blocos que dividem a altura da tela, um por modalidade.
 * Com `?data=`, registra naquele dia.
 */
export function RegisterPage() {
  const { date, today, query } = useRegisterDate();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <header>
        <h1 className="text-2xl font-bold">Registrar treino</h1>
        <p className="text-sm text-muted first-letter:uppercase">
          {date === today ? 'O que você treinou hoje?' : formatDateKey(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </header>

      {OPTIONS.map((option) => (
        <Link
          key={option.mode}
          to={option.to + query}
          className={`flex min-h-32 flex-1 flex-col justify-between rounded-3xl p-5 active:opacity-80 ${option.card}`}
        >
          <span className={`flex items-start justify-between ${option.tone}`}>
            {option.icon}
            <span aria-hidden className="text-2xl leading-none">
              ›
            </span>
          </span>
          <span>
            <span className="block text-3xl font-bold">{option.title}</span>
            <span className={`text-sm font-medium ${option.tone}`}>{option.hint}</span>
          </span>
        </Link>
      ))}
    </main>
  );
}
