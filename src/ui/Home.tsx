import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { repos } from '../data/repository';
import { useSyncState } from '../data/syncManager';
import { computeAnnualGoal, daysTrainedInMonth, goalYearFor, summarizeDays, weeklyConsistency } from '../domain/goals';
import type { WorkoutLog } from '../domain/schema';
import { formatDateKey, yearOfKey } from '../lib/date';
import { Calendar } from './Calendar';
import { DaySheet } from './DaySheet';
import { GoalsHero } from './Goals';
import { LogForm } from './LogForm';
import { useToday } from './useToday';

type Open = { kind: 'day'; date: string } | { kind: 'edit'; log: WorkoutLog } | null;

interface Props {
  email?: string;
}

const monthOf = (key: string) => ({ year: yearOfKey(key), month: Number(key.slice(5, 7)) - 1 });

export function Home({ email }: Props) {
  const today = useToday();
  const navigate = useNavigate();
  const syncFailed = useSyncState().status === 'error';
  const [view, setView] = useState(() => monthOf(today));
  const [open, setOpen] = useState<Open>(null);

  const logs = useLiveQuery(() => repos.logs.list(), []);
  const all = useMemo(() => logs ?? [], [logs]);
  const days = useMemo(() => summarizeDays(all), [all]);

  // O cartão de destaque é sempre do ano das metas (2027 em diante) e do mês corrente.
  const goalYear = goalYearFor(today);
  const goal = useMemo(() => computeAnnualGoal(all, goalYear, today), [all, goalYear, today]);
  const consistency = useMemo(() => weeklyConsistency(all, goalYear, today), [all, goalYear, today]);
  const monthDays = useMemo(() => daysTrainedInMonth(all, today.slice(0, 7)), [all, today]);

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
          <h1 className="text-2xl font-bold">
            Tá Pago <span className="tabular-nums text-accent">{goalYear}</span>
          </h1>
          {email && <p className="truncate text-sm text-muted">{email.split('@')[0]}</p>}
        </div>
        <Link
          to="/config"
          aria-label={syncFailed ? 'Configurações (falha ao sincronizar)' : 'Configurações'}
          className="relative grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted"
        >
          <svg viewBox="0 0 24 24" aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
          </svg>
          {syncFailed && <span className="absolute top-0 right-0 size-3 rounded-full bg-danger ring-2 ring-bg" />}
        </Link>
      </header>

      <GoalsHero
        goal={goal}
        started={yearOfKey(today) >= goalYear}
        consistency={consistency}
        monthName={formatDateKey(today, { month: 'long' })}
        monthDays={monthDays}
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
