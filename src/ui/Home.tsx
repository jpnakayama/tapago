import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repos } from '../data/repository';
import { requestSync, useSyncState, type SyncState } from '../data/syncManager';
import { computeAnnualGoal, goalYearFor, summarizeDays, weeklyConsistency, workoutsInMonth } from '../domain/goals';
import type { WorkoutLog } from '../domain/schema';
import { formatDateKey, yearOfKey } from '../lib/date';
import { setTheme, useTheme } from '../lib/theme';
import { Calendar } from './Calendar';
import { DaySheet } from './DaySheet';
import { GoalsHero } from './Goals';
import { LogForm } from './LogForm';
import { useToday } from './useToday';

const SYNC_LABEL: Record<SyncState['status'], string> = {
  off: 'Só neste aparelho',
  idle: 'Sincronizado',
  syncing: 'Sincronizando…',
  offline: 'Sem internet',
  error: 'Falha ao sincronizar',
};

const SYNC_DOT: Record<SyncState['status'], string> = {
  off: 'bg-muted',
  idle: 'bg-accent',
  syncing: 'bg-accent animate-pulse',
  offline: 'bg-free',
  error: 'bg-danger',
};

type Open = { kind: 'day'; date: string } | { kind: 'edit'; log: WorkoutLog } | null;

interface Props {
  email?: string;
  exit?: { label: string; run: () => void };
}

const monthOf = (key: string) => ({ year: yearOfKey(key), month: Number(key.slice(5, 7)) - 1 });

export function Home({ email, exit }: Props) {
  const today = useToday();
  const navigate = useNavigate();
  const theme = useTheme();
  const sync = useSyncState();
  const [view, setView] = useState(() => monthOf(today));
  const [open, setOpen] = useState<Open>(null);

  const logs = useLiveQuery(() => repos.logs.list(), []);
  const all = useMemo(() => logs ?? [], [logs]);
  const days = useMemo(() => summarizeDays(all), [all]);

  // O cartão de destaque é sempre do ano das metas (2027 em diante) e do mês corrente.
  const goalYear = goalYearFor(today);
  const goal = useMemo(() => computeAnnualGoal(all, goalYear, today), [all, goalYear, today]);
  const consistency = useMemo(() => weeklyConsistency(all, goalYear, today), [all, goalYear, today]);
  const monthWorkouts = useMemo(() => workoutsInMonth(all, today.slice(0, 7)), [all, today]);

  function changeMonth(delta: number) {
    setView(({ year, month }) => {
      const next = year * 12 + month + delta;
      return { year: Math.floor(next / 12), month: next % 12 };
    });
  }

  function edit(log: WorkoutLog) {
    if (log.mode === 'cardio') navigate(`/registrar/cardio?id=${log.id}`);
    else setOpen({ kind: 'edit', log });
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4 pb-32">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Treinos</h1>
          <button
            type="button"
            onClick={() => requestSync(0)}
            disabled={sync.status === 'off' || sync.status === 'syncing'}
            title={sync.error}
            className="mt-0.5 flex max-w-full items-center gap-1.5 text-xs text-muted"
          >
            <span className={`size-2 shrink-0 rounded-full ${SYNC_DOT[sync.status]}`} />
            <span className="truncate">
              {SYNC_LABEL[sync.status]}
              {email ? ` · ${email}` : ''}
            </span>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="mr-1 text-2xl font-bold tabular-nums text-accent">{goalYear}</span>
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'}
            className="grid size-10 place-items-center rounded-lg border border-line text-lg text-muted"
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>
          {exit && (
            <button type="button" onClick={exit.run} className="rounded-lg border border-line px-3 py-2 text-sm text-muted">
              {exit.label}
            </button>
          )}
        </div>
      </header>

      {sync.status === 'error' && sync.error && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {sync.error}
        </p>
      )}

      <GoalsHero
        goal={goal}
        started={yearOfKey(today) >= goalYear}
        consistency={consistency}
        monthName={formatDateKey(today, { month: 'long' })}
        monthWorkouts={monthWorkouts}
      />

      <Calendar
        year={view.year}
        month={view.month}
        today={today}
        days={days}
        onChangeMonth={changeMonth}
        onGoToday={() => setView(monthOf(today))}
        onSelect={(date) => setOpen({ kind: 'day', date })}
      />

      {open?.kind === 'day' && (
        <DaySheet
          date={open.date}
          day={days.get(open.date)}
          onClose={() => setOpen(null)}
          onAdd={() => {
            navigate(open.date === today ? '/registrar' : `/registrar?data=${open.date}`);
          }}
          onEdit={edit}
        />
      )}
      {open?.kind === 'edit' && (
        <LogForm
          key={open.log.id}
          date={open.log.date}
          today={today}
          log={open.log}
          onClose={() => setOpen(null)}
          onSaved={(date) => {
            // Mostra o dia salvo, mesmo que a data tenha sido trocada para outro mês/ano.
            setView(monthOf(date));
            setOpen({ kind: 'day', date });
          }}
        />
      )}
    </main>
  );
}
