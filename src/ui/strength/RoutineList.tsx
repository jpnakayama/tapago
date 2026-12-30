import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { repos } from '../../data/repository';
import { musclesFromExercises } from '../../domain/muscles';

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Aba Fichas: montagem das fichas de musculação. O registro do treino fica no botão Registrar. */
export function RoutineList() {
  const routines = useLiveQuery(async () => (await repos.routines.list()).sort((a, b) => a.code.localeCompare(b.code)), []);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4 pb-28">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Fichas</h1>
          <p className="text-sm text-muted">Monte e ajuste seus treinos de musculação</p>
        </div>
        <Link to="/fichas/nova" className="shrink-0 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          + Nova ficha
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

      <ul className="flex flex-col gap-3">
        {routines?.map((routine) => {
          const muscles = musclesFromExercises(routine.exercises);
          return (
            <li key={routine.id}>
              <Link to={`/fichas/${routine.id}/editar`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-strength/15 text-xl font-bold text-strength">
                  {routine.code}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{routine.title}</span>
                  <span className="block text-sm text-muted">
                    {routine.exercises.length === 1 ? '1 exercício' : `${routine.exercises.length} exercícios`}
                    {muscles.length > 0 && ` · ${muscles.join(', ')}`}
                  </span>
                  {routine.suggestedWeekdays && routine.suggestedWeekdays.length > 0 && (
                    <span className="mt-1 block text-xs text-muted">{routine.suggestedWeekdays.map((d) => WEEKDAY_SHORT[d]).join(', ')}</span>
                  )}
                </span>
                <span className="text-sm text-muted">Editar ›</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
