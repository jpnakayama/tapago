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
import { useTheme, type Theme } from '../../lib/theme';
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
  const [editing, setEditing] = useState<string | null>(null);
  const [mode, setModeState] = useState<GuidedMode>(readMode);
  const theme = useTheme();
  const cancelTones = useRef<() => void>(() => {});

  useWakeLock(session !== null);
  // Só o descanso precisa de relógio; o treino em si não é cronometrado.
  const now = useNow(Boolean(session?.rest), 200);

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
        <button type="button" onClick={() => navigate('/registrar/musculacao')} className="btn btn-quiet mt-4">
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

  function setMode(next: GuidedMode) {
    setModeState(next);
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      /* vale só para esta sessão */
    }
    // O descanso automático só existe no modo completo.
    if (next === 'simple' && session?.rest) {
      cancelTones.current();
      update({ ...session, rest: undefined });
    }
  }

  /** Modo simples: um toque marca (ou desmarca) o exercício inteiro, com todas as séries. */
  function toggleExercise(exerciseId: string) {
    if (!session) return;
    const current = session.sets[exerciseId] ?? [];
    const complete = !current.every((s) => s.completed);
    if (complete) vibrate(30);
    const sets = current.map((s) => ({ ...s, completed: complete }));
    update({ ...session, sets: { ...session.sets, [exerciseId]: sets }, rest: undefined });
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
  const ui = STYLE[theme];
  const simple = mode === 'simple';
  const exercisesDone = routine.exercises.filter((e) => {
    const sets = session.sets[e.id] ?? [];
    return sets.length > 0 && sets.every((s) => s.completed);
  }).length;
  const bar = simple
    ? exercisesDone / Math.max(1, routine.exercises.length)
    : progress.total
      ? progress.done / progress.total
      : 0;
  const allDone = progress.total > 0 && progress.done === progress.total;

  function extendRest() {
    if (!session || !rest) return;
    cancelTones.current();
    const left = (rest.endAt - Date.now()) / 1000 + 15;
    cancelTones.current = scheduleTones(END_OF_REST, left);
    update({ ...session, rest: { ...rest, endAt: rest.endAt + 15_000, totalSeconds: Math.max(rest.totalSeconds, left) } });
  }

  function skipRest() {
    if (!session) return;
    cancelTones.current();
    update({ ...session, rest: undefined });
  }

  return (
    <main className="mx-auto max-w-md p-4 pb-48">
      <header className="sticky top-0 z-10 -mx-4 mb-4 bg-bg/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="display truncate text-xl">
              Treino {routine.code} <span className="text-muted">· {routine.title}</span>
            </h1>
            <p className="text-sm tabular-nums text-muted">
              {simple ? `${exercisesDone} de ${routine.exercises.length} exercícios` : `${progress.done} de ${progress.total} séries`}
            </p>
          </div>
          <button type="button" onClick={() => navigate('/registrar/musculacao')} className={ui.small}>
            Pausar
          </button>
        </div>
        <div className={`mt-2 h-1.5 overflow-hidden bg-surface-2 ${ui.round}`}>
          <div className={`h-full bg-strength ${ui.round}`} style={{ width: `${bar * 100}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1" role="group" aria-label="Modo do treino">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)} className={ui.mode(mode === m.id)}>
              {m.label}
            </button>
          ))}
        </div>
      </header>

      <ol className={ui.list}>
        {routine.exercises.map((exercise) => {
          const sets = session.sets[exercise.id] ?? [];
          const done = sets.length > 0 && sets.every((s) => s.completed);
          const open = editing === exercise.id;
          if (simple) {
            const weight = sets.find((s) => s.weight)?.weight;
            return (
              <li key={exercise.id} className={ui.item}>
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className={`display text-xl leading-tight ${done ? 'text-muted line-through' : ''}`}>{exercise.name}</h2>
                    <p className="text-sm text-muted">
                      {exercise.sets} × {exercise.reps}
                      {weight ? ` · ${weight} kg` : ''} · {exercise.primaryMuscle}
                    </p>
                    {exercise.notes && <p className="text-sm text-muted">{exercise.notes}</p>}
                  </div>
                  <button
                    type="button"
                    aria-pressed={done}
                    aria-label={`${exercise.name}, ${done ? 'concluído' : 'marcar como concluído'}`}
                    onClick={() => toggleExercise(exercise.id)}
                    className={`display grid size-14 shrink-0 place-items-center text-2xl ${ui.set(done)}`}
                  >
                    ✓
                  </button>
                </div>
              </li>
            );
          }
          return (
            <li key={exercise.id} className={ui.item}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className={`display min-w-0 truncate text-xl ${done ? 'text-muted' : ''}`}>{exercise.name}</h2>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setEditing(open ? null : exercise.id)}
                  className="shrink-0 text-sm text-accent underline"
                >
                  {open ? 'fechar' : 'ajustar'}
                </button>
              </div>
              <p className="text-sm text-muted">
                {exercise.sets} × {exercise.reps} · descanso {exercise.restSeconds}s · {exercise.primaryMuscle}
              </p>
              {exercise.notes && <p className="text-sm text-muted">{exercise.notes}</p>}

              <div className="mt-3 flex flex-wrap gap-2">
                {sets.map((set, index) => (
                  <div key={index} className="flex w-14 flex-col items-center gap-1">
                    <button
                      type="button"
                      aria-pressed={set.completed}
                      aria-label={`${exercise.name}, série ${index + 1}, ${set.completed ? 'concluída' : 'marcar como concluída'}`}
                      onClick={() => toggleSet(exercise, index)}
                      className={`display grid size-14 place-items-center text-xl ${ui.set(set.completed)}`}
                    >
                      {set.completed ? '✓' : index + 1}
                    </button>
                    <span className="text-xs tabular-nums text-muted">
                      {set.reps || '–'}
                      {set.weight ? ` × ${set.weight}` : ''}
                    </span>
                  </div>
                ))}
              </div>

              {open && (
                <div className="mt-3 border-t border-line pt-3">
                  <div className="grid items-center gap-2 text-xs text-muted" style={{ gridTemplateColumns: '1.5rem 1fr 1fr' }}>
                    <span />
                    <span className="text-center">Repetições</span>
                    <span className="text-center">Carga (kg)</span>
                    {sets.map((set, index) => (
                      <SetRow
                        key={index}
                        number={index + 1}
                        name={exercise.name}
                        set={set}
                        inputClass={ui.input}
                        onChange={(change) => patchSet(exercise.id, index, change)}
                      />
                    ))}
                  </div>
                  <button type="button" onClick={() => addSet(exercise.id)} className="mt-2 text-sm text-muted underline">
                    + série extra
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <button type="button" onClick={() => void discard()} className="mt-6 w-full py-2 text-sm text-danger">
        Descartar treino
      </button>

      <div className="fixed inset-x-0 bottom-0 z-10 bg-bg/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-md flex-col gap-2">
          {rest && (
            <section aria-label="Descanso" className={ui.rest}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs opacity-70">Descanso · a seguir: {rest.label}</p>
                <p role="timer" className={`display text-4xl leading-none tabular-nums ${ui.restTime}`}>
                  {clock(restLeft)}
                </p>
              </div>
              <button type="button" onClick={extendRest} className={ui.restButton}>
                +15s
              </button>
              <button type="button" onClick={skipRest} className={ui.restButton}>
                Pular
              </button>
            </section>
          )}
          <button type="button" onClick={() => setFinishing(true)} className={ui.finish(allDone)}>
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

/**
 * Simples: só a lista de exercícios, com um check em cada um.
 * Completo: um check por série, descanso automático e ajuste de repetições e carga.
 */
type GuidedMode = 'simple' | 'full';
const MODE_KEY = 'treinos:guided-mode';
const MODES: { id: GuidedMode; label: string }[] = [
  { id: 'simple', label: 'Simples' },
  { id: 'full', label: 'Completo' },
];

function readMode(): GuidedMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'full' ? 'full' : 'simple';
  } catch {
    return 'simple';
  }
}

/** Aparência do treino guiado em cada tema: quadrados e linhas na Arena, cartões e círculos na Rotina. */
const STYLE: Record<
  Theme,
  {
    list: string;
    item: string;
    round: string;
    small: string;
    input: string;
    set: (done: boolean) => string;
    mode: (on: boolean) => string;
    rest: string;
    restTime: string;
    restButton: string;
    finish: (ready: boolean) => string;
  }
> = {
  arena: {
    list: 'flex flex-col',
    item: 'border-b border-line py-4 first:pt-0 last:border-b-0',
    round: '',
    small: 'display shrink-0 border border-line px-3 py-2 text-sm',
    input: 'w-full border border-line bg-bg px-2 py-2.5 text-center text-base text-ink tabular-nums outline-none focus:border-accent',
    set: (done) => (done ? 'bg-strength text-bg' : 'border border-line text-muted'),
    mode: (on) => `display py-2 text-sm ${on ? 'bg-ink text-bg' : 'bg-surface text-muted'}`,
    rest: 'flex items-center gap-2 bg-surface px-3 py-2',
    restTime: 'text-accent',
    restButton: 'display border border-line px-3 py-2.5 text-sm',
    finish: (ready) => `display w-full py-3.5 text-lg ${ready ? 'bg-accent text-bg' : 'border border-line'}`,
  },
  rotina: {
    list: 'flex flex-col gap-3',
    item: 'rounded-3xl bg-surface p-4',
    round: 'rounded-full',
    small: 'shrink-0 rounded-full bg-surface px-4 py-2 text-sm font-medium',
    input: 'w-full rounded-xl bg-bg px-2 py-2.5 text-center text-base text-ink tabular-nums outline-none',
    set: (done) => `rounded-full ${done ? 'bg-strength text-bg' : 'bg-bg text-muted'}`,
    mode: (on) => `rounded-full py-2 text-sm font-medium ${on ? 'bg-ink text-bg' : 'bg-surface text-muted'}`,
    rest: 'flex items-center gap-2 rounded-3xl bg-ink px-4 py-2.5 text-bg',
    restTime: 'text-bg',
    restButton: 'rounded-full bg-bg/15 px-3.5 py-2.5 text-sm font-medium',
    finish: (ready) => `w-full rounded-full py-3.5 font-semibold ${ready ? 'bg-accent text-bg' : 'bg-surface text-ink'}`,
  },
};

interface SetRowProps {
  number: number;
  name: string;
  set: SetDraft;
  inputClass: string;
  onChange: (change: Partial<SetDraft>) => void;
}

/** Linha de ajuste de uma série: repetições e carga. Marcar como feita fica nos botões acima. */
function SetRow({ number, name, set, inputClass, onChange }: SetRowProps) {
  return (
    <>
      <span className="text-center text-sm tabular-nums">{number}</span>
      <input
        inputMode="numeric"
        aria-label={`${name}, série ${number}, repetições`}
        value={set.reps}
        onChange={(e) => onChange({ reps: e.target.value })}
        className={inputClass}
      />
      <input
        inputMode="decimal"
        aria-label={`${name}, série ${number}, carga em kg`}
        value={set.weight}
        onChange={(e) => onChange({ weight: e.target.value })}
        className={inputClass}
      />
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
  // O treino não é cronometrado; a duração é opcional e fica em branco.
  const [duration, setDuration] = useState('');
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
            Duração (min, opcional)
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
        <button type="submit" className="btn btn-primary">
          Salvar treino
        </button>
      </form>
    </Sheet>
  );
}
