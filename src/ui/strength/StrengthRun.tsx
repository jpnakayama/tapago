import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repos } from '../../data/repository';
import { clearStrengthSession, loadStrengthSession, saveStrengthSession } from '../../data/sessionStore';
import { buildStrengthLog, validateMuscles } from '../../domain/logs';
import type { MuscleGroup, StrengthRoutine } from '../../domain/schema';
import {
  lastWeights,
  reconcileSession,
  sessionMuscles,
  sessionProgress,
  startSession,
  type SetDraft,
  type StrengthSession,
} from '../../domain/strength';
import { END_OF_REST, scheduleTones, unlockAudio, vibrate } from '../../lib/audio';
import { useWakeLock } from '../../lib/useWakeLock';
import { MusclePicker, fieldClass, labelClass } from '../MusclePicker';
import { Sheet } from '../Sheet';
import { useToday } from '../useToday';

const clock = (totalSeconds: number) =>
  `${Math.floor(totalSeconds / 60)}:${String(Math.floor(totalSeconds % 60)).padStart(2, '0')}`;

/** Relógio que acorda a cada `ms` enquanto `active`; o valor vem sempre de Date.now(). */
function useNow(active: boolean, ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(interval);
  }, [active, ms]);
  return now;
}

/** Execução guiada de uma ficha: marcar séries, descanso automático e fechamento. */
export function StrengthRun() {
  const { id } = useParams();
  const navigate = useNavigate();
  const routine = useLiveQuery(async () => (id ? ((await repos.routines.get(id)) ?? null) : null), [id]);
  const [session, setSession] = useState<StrengthSession | null>(null);
  const [finishing, setFinishing] = useState(false);
  const cancelTones = useRef<() => void>(() => {});

  useWakeLock(session !== null);
  const now = useNow(session !== null, session?.rest ? 200 : 1000);

  // Retoma o treino salvo desta ficha ou começa um novo com as últimas cargas usadas.
  useEffect(() => {
    if (!routine || session) return;
    let cancelled = false;
    void (async () => {
      const stored = await loadStrengthSession();
      const next =
        stored?.routineId === routine.id
          ? reconcileSession(routine, stored)
          : startSession(routine, lastWeights(await repos.logs.list(), routine.id), Date.now());
      if (cancelled) return;
      setSession(next);
      void saveStrengthSession(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [routine, session]);

  useEffect(() => () => cancelTones.current(), []);

  function update(next: StrengthSession) {
    setSession(next);
    void saveStrengthSession(next);
  }

  // Fim do descanso: o bip já foi agendado no relógio do áudio; aqui só vibra e limpa.
  const restOver = session?.rest !== undefined && now >= session.rest.endAt;
  useEffect(() => {
    if (!restOver || !session) return;
    vibrate([200, 100, 200]);
    update({ ...session, rest: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restOver]);

  if (routine === undefined) return null;
  if (routine === null) {
    return (
      <main className="mx-auto max-w-md p-6">
        <p className="text-muted">Ficha não encontrada.</p>
        <button type="button" onClick={() => navigate('/registrar/musculacao')} className="mt-4 rounded-xl bg-surface-2 px-4 py-3">
          Voltar
        </button>
      </main>
    );
  }
  if (!session) return null;

  const progress = sessionProgress(session);

  function startRest(seconds: number, label: string, base: StrengthSession) {
    cancelTones.current();
    if (seconds <= 0) return update({ ...base, rest: undefined });
    cancelTones.current = scheduleTones(END_OF_REST, seconds);
    update({ ...base, rest: { endAt: Date.now() + seconds * 1000, totalSeconds: seconds, label } });
  }

  function patchSet(exerciseId: string, index: number, change: Partial<SetDraft>) {
    if (!session) return;
    const sets = session.sets[exerciseId].map((s, i) => (i === index ? { ...s, ...change } : s));
    update({ ...session, sets: { ...session.sets, [exerciseId]: sets } });
  }

  function toggleSet(exercise: StrengthRoutine['exercises'][number], index: number) {
    if (!session) return;
    unlockAudio();
    const current = session.sets[exercise.id][index];
    const sets = session.sets[exercise.id].map((s, i) => (i === index ? { ...s, completed: !s.completed } : s));
    const next = { ...session, sets: { ...session.sets, [exercise.id]: sets } };
    if (current.completed) return update(next);

    vibrate(30);
    const after = sessionProgress(next);
    if (after.done === after.total) {
      cancelTones.current();
      return update({ ...next, rest: undefined });
    }
    const nextInExercise = sets.findIndex((s) => !s.completed);
    const label = nextInExercise >= 0 ? `${exercise.name} · série ${nextInExercise + 1}` : 'Próximo exercício';
    startRest(exercise.restSeconds, label, next);
  }

  function addSet(exerciseId: string) {
    if (!session) return;
    const current = session.sets[exerciseId];
    const last = current.at(-1);
    const sets = [...current, { reps: last?.reps ?? '', weight: last?.weight ?? '', completed: false }];
    update({ ...session, sets: { ...session.sets, [exerciseId]: sets } });
  }

  async function discard() {
    if (progress.done > 0 && !window.confirm('Descartar este treino? As séries marcadas serão perdidas.')) return;
    cancelTones.current();
    await clearStrengthSession();
    navigate('/registrar/musculacao');
  }

  const rest = session.rest;
  const restLeft = rest ? Math.max(0, Math.ceil((rest.endAt - now) / 1000)) : 0;
  const input = 'w-full rounded-lg border border-line bg-bg px-2 py-2.5 text-center tabular-nums outline-none focus:border-accent';

  return (
    <main className="mx-auto max-w-md p-4 pb-44">
      <header className="sticky top-0 z-10 -mx-4 mb-4 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold">
              Treino {routine.code} — {routine.title}
            </h1>
            <p className="text-sm tabular-nums text-muted">
              {clock((now - session.startedAt) / 1000)} · {progress.done}/{progress.total} séries
            </p>
          </div>
          <button type="button" onClick={() => navigate('/registrar/musculacao')} className="shrink-0 rounded-lg bg-surface-2 px-3 py-2 text-sm">
            Pausar
          </button>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-accent" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
        </div>
      </header>

      <ol className="flex flex-col gap-3">
        {routine.exercises.map((exercise) => {
          const sets = session.sets[exercise.id] ?? [];
          const allDone = sets.length > 0 && sets.every((s) => s.completed);
          return (
            <li key={exercise.id} className={`rounded-2xl border bg-surface p-4 ${allDone ? 'border-accent/40' : 'border-line'}`}>
              <h2 className="font-semibold">
                {allDone && <span className="text-accent">✓ </span>}
                {exercise.name}
              </h2>
              <p className="text-sm text-muted">
                {exercise.sets} × {exercise.reps} · descanso {exercise.restSeconds}s · {exercise.primaryMuscle}
              </p>
              {exercise.notes && <p className="mt-1 text-sm text-muted">{exercise.notes}</p>}

              <div
                className="mt-3 grid items-center gap-2 text-xs text-muted"
                style={{ gridTemplateColumns: '1.5rem 1fr 1fr 3rem' }}
              >
                <span />
                <span className="text-center">Repetições</span>
                <span className="text-center">Carga (kg)</span>
                <span />
                {sets.map((set, index) => (
                  <SetRow
                    key={index}
                    number={index + 1}
                    name={exercise.name}
                    set={set}
                    inputClass={input}
                    onChange={(change) => patchSet(exercise.id, index, change)}
                    onToggle={() => toggleSet(exercise, index)}
                  />
                ))}
              </div>
              <button type="button" onClick={() => addSet(exercise.id)} className="mt-2 text-sm text-muted underline">
                + série extra
              </button>
            </li>
          );
        })}
      </ol>

      <button type="button" onClick={() => void discard()} className="mt-6 w-full py-2 text-sm text-danger">
        Descartar treino
      </button>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md flex-col gap-3">
          {rest && (
            <section aria-label="Descanso" className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">Descanso · a seguir: {rest.label}</p>
                <p role="timer" className="text-4xl font-bold tabular-nums text-accent">
                  {clock(restLeft)}
                </p>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full bg-accent" style={{ width: `${Math.min(100, (restLeft / rest.totalSeconds) * 100)}%` }} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelTones.current();
                  const left = (rest.endAt - Date.now()) / 1000 + 15;
                  cancelTones.current = scheduleTones(END_OF_REST, left);
                  update({ ...session, rest: { ...rest, endAt: rest.endAt + 15_000, totalSeconds: Math.max(rest.totalSeconds, left) } });
                }}
                className="rounded-xl bg-surface-2 px-4 py-3 font-semibold"
              >
                +15s
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelTones.current();
                  update({ ...session, rest: undefined });
                }}
                className="rounded-xl bg-surface-2 px-4 py-3 font-semibold"
              >
                Pular
              </button>
            </section>
          )}
          <button
            type="button"
            onClick={() => setFinishing(true)}
            className={`w-full rounded-xl px-4 py-3.5 font-semibold ${progress.done === progress.total ? 'bg-accent text-bg' : 'bg-surface-2 text-ink'}`}
          >
            Finalizar treino
          </button>
        </div>
      </div>

      {finishing && (
        <FinishSheet
          routine={routine}
          session={session}
          onClose={() => setFinishing(false)}
          onSaved={() => {
            cancelTones.current();
            navigate('/', { replace: true });
          }}
        />
      )}
    </main>
  );
}

interface SetRowProps {
  number: number;
  name: string;
  set: SetDraft;
  inputClass: string;
  onChange: (change: Partial<SetDraft>) => void;
  onToggle: () => void;
}

function SetRow({ number, name, set, inputClass, onChange, onToggle }: SetRowProps) {
  return (
    <>
      <span className="text-center text-sm tabular-nums">{number}</span>
      <input
        inputMode="numeric"
        aria-label={`${name}, série ${number}, repetições`}
        value={set.reps}
        onChange={(e) => onChange({ reps: e.target.value })}
        className={`${inputClass} text-base ${set.completed ? 'text-muted' : 'text-ink'}`}
      />
      <input
        inputMode="decimal"
        aria-label={`${name}, série ${number}, carga em kg`}
        value={set.weight}
        onChange={(e) => onChange({ weight: e.target.value })}
        className={`${inputClass} text-base ${set.completed ? 'text-muted' : 'text-ink'}`}
      />
      <button
        type="button"
        aria-pressed={set.completed}
        aria-label={`${name}, série ${number}, ${set.completed ? 'concluída' : 'marcar como concluída'}`}
        onClick={onToggle}
        className={`grid h-11 place-items-center rounded-lg text-lg font-bold ${set.completed ? 'bg-accent text-bg' : 'border border-line text-muted'}`}
      >
        ✓
      </button>
    </>
  );
}

interface FinishProps {
  routine: StrengthRoutine;
  session: StrengthSession;
  onClose: () => void;
  onSaved: () => void;
}

/** Fechamento: grupos musculares já vêm preenchidos pelos exercícios feitos e podem ser ajustados. */
function FinishSheet({ routine, session, onClose, onSaved }: FinishProps) {
  const today = useToday();
  const progress = sessionProgress(session);
  const [date, setDate] = useState(today);
  const [duration, setDuration] = useState(() => String(Math.max(1, Math.round((Date.now() - session.startedAt) / 60_000))));
  const [groups, setGroups] = useState<MuscleGroup[]>(() => sessionMuscles(routine, session));
  const [custom, setCustom] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const saving = useRef(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const log = buildStrengthLog(routine, session, { date, durationMinutes: Number(duration), notes, groups, custom });
    const problem = validateMuscles(log);
    if (problem) {
      setError(problem);
      return;
    }
    // toque duplo em Salvar não pode gravar duas vezes
    if (saving.current) return;
    saving.current = true;
    await repos.logs.save(log);
    await clearStrengthSession();
    onSaved();
  }

  return (
    <Sheet title="Finalizar treino" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className={progress.done === 0 ? 'text-sm text-danger' : 'text-sm text-muted'}>
          {progress.done === 0
            ? 'Nenhuma série foi marcada. Dá para salvar assim mesmo.'
            : `${progress.done} de ${progress.total} séries concluídas.`}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Data
            <input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
          </label>
          <label className={labelClass}>
            Duração (min)
            <input type="number" inputMode="numeric" min={1} max={600} value={duration} onChange={(e) => setDuration(e.target.value)} className={fieldClass} />
          </label>
        </div>
        <MusclePicker
          legend="Grupos musculares (preenchidos pelos exercícios feitos)"
          groups={groups}
          custom={custom}
          onChange={(g, c) => {
            setGroups(g);
            setCustom(c);
            setError(null);
          }}
        />
        <label className={labelClass}>
          Observações (opcional)
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={fieldClass} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button type="submit" className="rounded-xl bg-accent px-4 py-3 font-semibold text-bg">
          Salvar treino
        </button>
      </form>
    </Sheet>
  );
}
