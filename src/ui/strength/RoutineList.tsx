import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { repos } from '../../data/repository';
import type { StrengthRoutine } from '../../domain/schema';
import { weekdayOfKey } from '../../lib/date';
import { useTheme } from '../../lib/theme';
import { useToday } from '../useToday';

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAY_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const exerciseCount = (n: number) => (n === 1 ? '1 exercício' : `${n} exercícios`);

/** Aba Fichas: montagem das fichas de musculação. O registro do treino fica no botão Registrar. */
export function RoutineList() {
  const theme = useTheme();
  const today = useToday();
  const routines = useLiveQuery(async () => (await repos.routines.list()).sort((a, b) => a.code.localeCompare(b.code)), []);
  const List = theme === 'arena' ? ArenaList : RotinaGrid;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="display text-2xl">Fichas</h1>
          <p className="text-sm text-muted">Seus treinos de musculação</p>
        </div>
        <Link
          to="/fichas/nova"
          className={
            theme === 'arena'
              ? 'display shrink-0 border border-accent px-3 py-2 text-sm text-accent'
              : 'shrink-0 rounded-full bg-ink px-4 py-2 text-sm font-medium text-bg'
          }
        >
          + Nova
        </Link>
      </header>

      {routines?.length === 0 && (
        <section className="rounded-2xl border border-dashed border-line p-6 text-center">
          <p className="text-muted">Monte suas fichas (Treino A, B, C…) com exercícios, séries, repetições e descanso.</p>
          <Link to="/fichas/nova" className="mt-4 inline-block rounded-xl bg-accent px-5 py-3 font-semibold text-bg">
            Criar primeira ficha
          </Link>
        </section>
      )}

      {routines && routines.length > 0 && <List routines={routines} weekday={weekdayOfKey(today)} />}
    </main>
  );
}

interface ListProps {
  routines: StrengthRoutine[];
  /** Dia da semana de hoje (0 = domingo), para destacar a ficha sugerida. */
  weekday: number;
}

/** Arena: blocos com a letra vazada ao fundo e os dias sugeridos acesos. */
function ArenaList({ routines }: ListProps) {
  return (
    <ul className="flex flex-1 flex-col gap-3">
      {routines.map((routine) => (
        <li key={routine.id} className="flex max-h-52 min-h-32 flex-1">
          <Link
            to={`/fichas/${routine.id}/editar`}
            className="relative flex flex-1 flex-col justify-between overflow-hidden bg-surface p-4 active:opacity-70"
          >
            <span aria-hidden className="display pointer-events-none absolute -top-8 -right-1 text-[12rem] leading-none text-surface-2">
              {routine.code}
            </span>
            <span className="relative">
              <span className="display block text-sm text-accent">Treino {routine.code}</span>
              <span className="display block text-3xl leading-[1.05]">{routine.title}</span>
            </span>
            <span className="relative flex items-center justify-between gap-3">
              <span className="text-sm text-muted">{exerciseCount(routine.exercises.length)}</span>
              <span className="flex gap-0.5" aria-label={weekdaysLabel(routine)}>
                {WEEKDAY_LETTER.map((letter, day) => {
                  const on = routine.suggestedWeekdays?.includes(day);
                  return (
                    <span
                      key={day}
                      aria-hidden
                      className={`grid size-5 place-items-center text-xs ${on ? 'bg-accent font-semibold text-bg' : 'text-muted/60'}`}
                    >
                      {letter}
                    </span>
                  );
                })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Rotina: grade de cartões quadrados; a ficha sugerida para hoje fica em laranja. */
function RotinaGrid({ routines, weekday }: ListProps) {
  return (
    <ul className="grid grid-cols-2 gap-3">
      {routines.map((routine) => {
        const suggested = routine.suggestedWeekdays?.includes(weekday) ?? false;
        const soft = suggested ? 'text-bg/80' : 'text-muted';
        return (
          <li key={routine.id}>
            <Link
              to={`/fichas/${routine.id}/editar`}
              className={`flex aspect-square flex-col justify-between rounded-3xl p-4 active:opacity-80 ${
                suggested ? 'bg-accent text-bg' : 'bg-surface text-ink'
              }`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="display text-6xl leading-[0.85]">{routine.code}</span>
                <span className={`text-xs ${soft}`}>{routine.exercises.length} ex.</span>
              </span>
              <span>
                <span className="display block text-lg leading-tight">{routine.title}</span>
                <span className={`text-xs ${soft}`}>{suggested ? 'sugerida hoje' : weekdaysLabel(routine)}</span>
              </span>
            </Link>
          </li>
        );
      })}
      <li>
        <Link
          to="/fichas/nova"
          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-3xl border-2 border-dashed border-line text-muted active:opacity-70"
        >
          <span aria-hidden className="text-3xl leading-none">
            +
          </span>
          <span className="text-sm">Nova ficha</span>
        </Link>
      </li>
    </ul>
  );
}

function weekdaysLabel(routine: StrengthRoutine): string {
  const days = routine.suggestedWeekdays ?? [];
  return days.length ? days.map((d) => WEEKDAY_SHORT[d].toLowerCase()).join(', ') : 'sem dia fixo';
}
