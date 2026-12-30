import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { WorkoutMode } from '../../domain/schema';
import { formatDateKey } from '../../lib/date';
import { useTheme } from '../../lib/theme';
import { DumbbellIcon, HeartbeatIcon, StopwatchIcon } from '../icons';
import { useRegisterDate } from './useRegisterDate';

interface Option {
  mode: WorkoutMode;
  to: string;
  title: string;
  hint: string;
  icon: ReactNode;
  /** Cor da modalidade: texto e fundo suave. */
  tone: string;
  tint: string;
}

const OPTIONS: Option[] = [
  {
    mode: 'strength',
    to: '/registrar/musculacao',
    title: 'Musculação',
    hint: 'Escolha uma das suas fichas',
    icon: <DumbbellIcon className="size-7" />,
    tone: 'text-strength',
    tint: 'bg-strength/15',
  },
  {
    mode: 'free',
    to: '/livre',
    title: 'Treino livre',
    hint: 'Circuito com timer',
    icon: <StopwatchIcon className="size-7" />,
    tone: 'text-free',
    tint: 'bg-free/15',
  },
  {
    mode: 'cardio',
    to: '/registrar/cardio',
    title: 'Cardio',
    hint: 'Corrida, caminhada ou bike',
    icon: <HeartbeatIcon className="size-7" />,
    tone: 'text-cardio',
    tint: 'bg-cardio/15',
  },
];

/**
 * Página "Registrar treino": uma opção por modalidade, dividindo a altura da tela.
 * Com `?data=`, registra naquele dia.
 */
export function RegisterPage() {
  const theme = useTheme();
  const { date, today, query } = useRegisterDate();
  const subtitle =
    date === today ? 'O que você treinou hoje?' : formatDateKey(date, { weekday: 'long', day: 'numeric', month: 'long' });

  // Arena: lista numerada, títulos gigantes, sem caixas.
  if (theme === 'arena') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
        <header className="pb-2">
          <h1 className="display text-2xl">Registrar</h1>
          <p className="text-sm text-muted first-letter:uppercase">{subtitle}</p>
        </header>
        {OPTIONS.map((option, i) => (
          <Link
            key={option.mode}
            to={option.to + query}
            className="flex min-h-28 flex-1 flex-col justify-center gap-1 border-b border-line py-4 last:border-b-0 active:opacity-70"
          >
            <span className="flex items-center justify-between">
              <span className={`display text-base tabular-nums ${option.tone}`}>{String(i + 1).padStart(2, '0')}</span>
              <span aria-hidden className="text-2xl leading-none text-muted">
                ↗
              </span>
            </span>
            <span className="display text-[3.25rem] leading-[0.95]">{option.title}</span>
            <span className="text-sm text-muted">{option.hint}</span>
          </Link>
        ))}
      </main>
    );
  }

  // Rotina: três cartões em tom suave, ícone em bloco escuro.
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <header>
        <h1 className="display text-2xl">Registrar treino</h1>
        <p className="text-sm text-muted first-letter:uppercase">{subtitle}</p>
      </header>
      {OPTIONS.map((option) => (
        <Link
          key={option.mode}
          to={option.to + query}
          className={`flex min-h-32 flex-1 flex-col justify-between rounded-3xl p-5 active:opacity-80 ${option.tint}`}
        >
          <span className="flex items-start justify-between">
            <span className="grid size-13 place-items-center rounded-2xl bg-ink text-bg">{option.icon}</span>
            <span aria-hidden className="grid size-9 place-items-center rounded-full bg-surface text-lg text-ink">
              →
            </span>
          </span>
          <span>
            <span className="display block text-3xl leading-tight">{option.title}</span>
            <span className={`text-sm font-medium ${option.tone}`}>{option.hint}</span>
          </span>
        </Link>
      ))}
    </main>
  );
}
