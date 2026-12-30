import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repos } from '../../data/repository';
import { MUSCLE_GROUPS, type MuscleGroup, type StrengthExercise, type StrengthRoutine } from '../../domain/schema';
import { parseNumber } from '../../domain/strength';
import { newId } from '../../lib/date';
import { chipClass, fieldClass, labelClass } from '../MusclePicker';
import { WEEKDAY_SHORT } from './RoutineList';

/** Exercício em edição: números ficam como texto até salvar. */
interface ExerciseDraft {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  sets: string;
  reps: string;
  rest: string;
  weight: string;
  notes: string;
}

const toDraft = (e: StrengthExercise): ExerciseDraft => ({
  id: e.id,
  name: e.name,
  primaryMuscle: e.primaryMuscle,
  secondaryMuscles: e.secondaryMuscles,
  sets: String(e.sets),
  reps: e.reps,
  rest: String(e.restSeconds),
  weight: e.targetWeightKg === undefined ? '' : String(e.targetWeightKg).replace('.', ','),
  notes: e.notes ?? '',
});

const blankExercise = (): ExerciseDraft => ({
  id: newId(),
  name: '',
  primaryMuscle: 'Peito',
  secondaryMuscles: [],
  sets: '3',
  reps: '10',
  rest: '60',
  weight: '',
  notes: '',
});

export function RoutineEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [existing, setExisting] = useState<StrengthRoutine | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [exercises, setExercises] = useState<ExerciseDraft[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    void (async () => {
      const all = await repos.routines.list();
      const routine = id ? all.find((r) => r.id === id) : undefined;
      if (routine) {
        setExisting(routine);
        setCode(routine.code);
        setTitle(routine.title);
        setWeekdays(routine.suggestedWeekdays ?? []);
        setExercises(routine.exercises.map(toDraft));
      } else {
        // próxima letra livre: A, B, C…
        const used = new Set(all.map((r) => r.code.toUpperCase()));
        setCode('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find((c) => !used.has(c)) ?? '');
        const first = blankExercise();
        setExercises([first]);
        setOpenId(first.id);
      }
      setLoaded(true);
    })();
  }, [id]);

  function patch(exerciseId: string, change: Partial<ExerciseDraft>) {
    setError(null);
    setExercises((list) => list.map((e) => (e.id === exerciseId ? { ...e, ...change } : e)));
  }

  function move(index: number, delta: number) {
    setExercises((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });
  }

  function addExercise() {
    const next = blankExercise();
    const last = exercises.at(-1);
    if (last) next.primaryMuscle = last.primaryMuscle;
    setExercises([...exercises, next]);
    setOpenId(next.id);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const invalid = exercises.find((x) => !x.name.trim() || !(Number(x.sets) >= 1) || !x.reps.trim());
    if (invalid) {
      setOpenId(invalid.id);
      setError('Todo exercício precisa de nome, ao menos 1 série e as repetições.');
      return;
    }
    // toque duplo em Salvar não pode gravar duas vezes
    if (saving.current) return;
    saving.current = true;
    await repos.routines.save({
      ...existing,
      code: code.trim().toUpperCase(),
      title: title.trim(),
      suggestedWeekdays: weekdays.length ? [...weekdays].sort() : undefined,
      exercises: exercises.map((x) => ({
        id: x.id,
        name: x.name.trim(),
        primaryMuscle: x.primaryMuscle,
        secondaryMuscles: x.secondaryMuscles.filter((m) => m !== x.primaryMuscle),
        sets: Math.round(Number(x.sets)),
        reps: x.reps.trim(),
        restSeconds: Math.max(0, Math.round(parseNumber(x.rest) ?? 0)),
        targetWeightKg: parseNumber(x.weight),
        notes: x.notes.trim() || undefined,
      })),
    });
    navigate('/fichas');
  }

  async function remove() {
    if (existing) await repos.routines.remove(existing.id);
    navigate('/fichas');
  }

  if (!loaded) return null;
  const small = 'rounded-lg bg-surface-2 px-3 py-2 text-sm disabled:opacity-30';

  return (
    <main className="mx-auto max-w-md p-4 pb-10">
      <header className="mb-4 flex items-center gap-3">
        <button type="button" onClick={() => navigate('/fichas')} aria-label="Voltar" className="grid size-10 place-items-center rounded-full bg-surface-2 text-lg">
          ‹
        </button>
        <h1 className="text-xl font-bold">{existing ? 'Editar ficha' : 'Nova ficha'}</h1>
      </header>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex gap-3">
          <label className={`${labelClass} w-20`}>
            Código
            <input required maxLength={3} value={code} onChange={(e) => setCode(e.target.value)} className={`${fieldClass} text-center font-bold uppercase`} />
          </label>
          <label className={`${labelClass} flex-1`}>
            Título
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Peito & Tríceps" className={fieldClass} />
          </label>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm text-muted">Dias sugeridos (opcional)</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_SHORT.map((name, day) => {
              const on = weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setWeekdays(on ? weekdays.filter((d) => d !== day) : [...weekdays, day])}
                  className={`rounded-lg border py-2 text-xs ${on ? 'border-accent bg-accent/15 text-ink' : 'border-line text-muted'}`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </fieldset>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Exercícios</h2>
          <ol className="flex flex-col gap-2">
            {exercises.map((x, index) => {
              const open = openId === x.id;
              return (
                <li key={x.id} className="rounded-2xl border border-line bg-surface">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : x.id)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{x.name.trim() || `Exercício ${index + 1}`}</span>
                      <span className="text-sm text-muted">
                        {x.sets || '?'} × {x.reps || '?'} · {x.primaryMuscle} · descanso {x.rest || 0}s
                      </span>
                    </span>
                    <span className="text-muted">{open ? '▴' : '▾'}</span>
                  </button>

                  {open && (
                    <div className="flex flex-col gap-3 border-t border-line p-4">
                      <label className={labelClass}>
                        Nome
                        <input value={x.name} onChange={(e) => patch(x.id, { name: e.target.value })} placeholder="Ex.: Supino reto" className={fieldClass} />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <label className={labelClass}>
                          Séries
                          <input type="number" inputMode="numeric" min={1} max={20} value={x.sets} onChange={(e) => patch(x.id, { sets: e.target.value })} className={fieldClass} />
                        </label>
                        <label className={labelClass}>
                          Repetições
                          <input value={x.reps} onChange={(e) => patch(x.id, { reps: e.target.value })} placeholder="8-10, 12, até a falha" className={fieldClass} />
                        </label>
                        <label className={labelClass}>
                          Descanso (s)
                          <input type="number" inputMode="numeric" min={0} max={900} step={5} value={x.rest} onChange={(e) => patch(x.id, { rest: e.target.value })} className={fieldClass} />
                        </label>
                        <label className={labelClass}>
                          Carga (kg, opcional)
                          <input inputMode="decimal" value={x.weight} onChange={(e) => patch(x.id, { weight: e.target.value })} className={fieldClass} />
                        </label>
                      </div>
                      <label className={labelClass}>
                        Grupo muscular principal
                        <select value={x.primaryMuscle} onChange={(e) => patch(x.id, { primaryMuscle: e.target.value as MuscleGroup })} className={fieldClass}>
                          {MUSCLE_GROUPS.map((m) => (
                            <option key={m}>{m}</option>
                          ))}
                        </select>
                      </label>
                      <fieldset>
                        <legend className="mb-2 text-sm text-muted">Grupos secundários (opcional)</legend>
                        <div className="flex flex-wrap gap-2">
                          {MUSCLE_GROUPS.filter((m) => m !== x.primaryMuscle).map((m) => {
                            const on = x.secondaryMuscles.includes(m);
                            return (
                              <button
                                key={m}
                                type="button"
                                aria-pressed={on}
                                onClick={() =>
                                  patch(x.id, {
                                    secondaryMuscles: on ? x.secondaryMuscles.filter((s) => s !== m) : [...x.secondaryMuscles, m],
                                  })
                                }
                                className={chipClass(on)}
                              >
                                {m}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                      <label className={labelClass}>
                        Observações (opcional)
                        <input value={x.notes} onChange={(e) => patch(x.id, { notes: e.target.value })} className={fieldClass} />
                      </label>
                      <div className="flex gap-2">
                        <button type="button" disabled={index === 0} onClick={() => move(index, -1)} className={small}>
                          ↑ Subir
                        </button>
                        <button type="button" disabled={index === exercises.length - 1} onClick={() => move(index, 1)} className={small}>
                          ↓ Descer
                        </button>
                        <button type="button" onClick={() => setExercises(exercises.filter((e) => e.id !== x.id))} className={`${small} ml-auto text-danger`}>
                          Remover
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <button type="button" onClick={addExercise} className="mt-2 w-full rounded-xl border border-dashed border-line py-3 text-sm text-muted">
            + Adicionar exercício
          </button>
        </section>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <button type="submit" className="rounded-xl bg-accent px-4 py-3 font-semibold text-bg">
          Salvar ficha
        </button>

        {existing &&
          (confirmDelete ? (
            <div className="flex gap-2">
              <button type="button" onClick={remove} className="flex-1 rounded-xl bg-danger px-4 py-3 font-semibold text-bg">
                Excluir de vez
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="flex-1 rounded-xl bg-surface-2 px-4 py-3">
                Cancelar
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="py-2 text-sm text-danger">
              Excluir esta ficha
            </button>
          ))}
      </form>
    </main>
  );
}
