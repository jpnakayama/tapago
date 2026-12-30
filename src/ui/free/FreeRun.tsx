import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repos } from '../../data/repository';
import {
  addTime,
  buildTimeline,
  completedRounds,
  createTimer,
  pause,
  planTones,
  resume,
  skip,
  start,
  tick,
  view,
  type Segment,
  type TimerState,
} from '../../domain/freeTimer';
import { buildFreeLog, freeLogDefaults, validateMuscles } from '../../domain/logs';
import type { FreeWorkoutTemplate, MuscleGroup } from '../../domain/schema';
import { scheduleTones, unlockAudio, vibrate } from '../../lib/audio';
import { useWakeLock } from '../../lib/useWakeLock';
import { MusclePicker, fieldClass, labelClass } from '../MusclePicker';
import { Sheet } from '../Sheet';
import { useToday } from '../useToday';
import { clock } from './format';

export function FreeRun() {
  const { id } = useParams();
  const navigate = useNavigate();
  const template = useLiveQuery(async () => (id ? ((await repos.templates.get(id)) ?? null) : null), [id]);

  if (template === undefined) return null;
  if (template === null) {
    return (
      <main className="mx-auto max-w-md p-6">
        <p className="text-muted">Circuito não encontrado.</p>
        <button type="button" onClick={() => navigate('/livre')} className="mt-4 rounded-xl bg-surface-2 px-4 py-3">
          Voltar
        </button>
      </main>
    );
  }
  return <Timer key={`${template.id}:${template.updatedAt}`} template={template} />;
}

const KIND_LABEL: Record<Segment['kind'], string> = { prep: 'Preparar', exercise: 'Exercício', rest: 'Intervalo' };
const KIND_BG: Record<Segment['kind'], string> = { prep: 'bg-surface', exercise: 'bg-free/25', rest: 'bg-strength/25' };
const KIND_TEXT: Record<Segment['kind'], string> = { prep: 'text-ink', exercise: 'text-free', rest: 'text-strength' };

/** Timer em tela cheia. Todo o tempo vem do motor por timestamp; aqui só se desenha e se agenda o som. */
function Timer({ template }: { template: FreeWorkoutTemplate }) {
  const navigate = useNavigate();
  const timeline = useMemo(() => buildTimeline(template), [template]);
  const [state, setState] = useState<TimerState>(() => createTimer(timeline));
  const [now, setNow] = useState(() => Date.now());
  const [finishing, setFinishing] = useState(false);
  const stateRef = useRef(state);
  const cancelTones = useRef<() => void>(() => {});

  useWakeLock(state.status === 'running' || state.status === 'paused');

  /** Reagenda todos os bips restantes a partir do estado dado. */
  function reschedule(next: TimerState) {
    cancelTones.current();
    cancelTones.current =
      next.status === 'running' ? scheduleTones(planTones(timeline, next.index, next.endsAt - Date.now())) : () => {};
  }

  function commit(next: TimerState) {
    stateRef.current = next;
    setState(next);
    setNow(Date.now());
  }

  /** Ação do usuário: muda o estado e refaz o plano de som. */
  function apply(next: TimerState) {
    commit(next);
    reschedule(next);
  }

  useEffect(() => {
    if (state.status !== 'running') return;
    const step = () => {
      const t = Date.now();
      const current = stateRef.current;
      const next = tick(timeline, current, t);
      if (next !== current) {
        vibrate(next.status === 'finished' ? [200, 100, 200, 100, 400] : 150);
        commit(next);
        if (next.status === 'finished') setFinishing(true);
      } else {
        setNow(t);
      }
    };
    const interval = setInterval(step, 100);
    // Ao voltar para o app, acerta o estado na hora e refaz os bips (o áudio pode ter sido suspenso).
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      step();
      reschedule(stateRef.current);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, timeline]);

  useEffect(() => () => cancelTones.current(), []);

  const v = view(timeline, state, now);
  const segment = v.segment;
  const idle = state.status === 'idle';
  const finished = state.status === 'finished';
  const active = state.status === 'running' || state.status === 'paused';
  const secondsLeft = Math.ceil(v.remainingMs / 1000);
  const kind = segment?.kind ?? 'prep';

  function exit() {
    if (active && !window.confirm('Sair do timer? O treino em andamento será perdido.')) return;
    cancelTones.current();
    navigate('/livre');
  }

  const control = 'flex-1 rounded-2xl bg-ink/10 py-4 text-sm font-semibold disabled:opacity-30';

  return (
    <main className={`flex min-h-dvh flex-col transition-colors duration-300 ${finished ? 'bg-accent/20' : KIND_BG[kind]}`}>
      <header className="flex items-center justify-between gap-3 p-4">
        <button type="button" onClick={exit} aria-label="Sair do timer" className="grid size-11 place-items-center rounded-full bg-ink/10 text-lg">
          ✕
        </button>
        <div className="min-w-0 text-right">
          <p className="truncate font-semibold">{template.name}</p>
          <p className="text-sm tabular-nums text-muted">
            {segment && segment.round > 0 ? `Série ${segment.round} de ${template.rounds} · ` : ''}
            falta {clock(Math.ceil(v.totalRemainingMs / 1000))}
          </p>
        </div>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
        {finished ? (
          <>
            <p className="text-5xl font-bold text-accent">Concluído!</p>
            <p className="text-muted">{clock(Math.round(v.activeMs / 1000))} de treino</p>
          </>
        ) : (
          <>
            <p className={`text-sm font-semibold uppercase tracking-[0.2em] ${KIND_TEXT[kind]}`}>{KIND_LABEL[kind]}</p>
            <h1 className="text-3xl leading-tight font-bold">{segment?.label}</h1>
            <p role="timer" aria-live="off" className="text-[9rem] leading-none font-bold tabular-nums">
              {secondsLeft >= 60 ? clock(secondsLeft) : secondsLeft}
            </p>
            {segment?.instructions && <p className="max-w-xs text-muted">{segment.instructions}</p>}
            {state.status === 'paused' && <p className="font-semibold text-accent">Pausado</p>}
          </>
        )}
      </section>

      {!finished && (
        <div className="px-4">
          <div className="h-2 overflow-hidden rounded-full bg-ink/10">
            <div className={`h-full ${kind === 'rest' ? 'bg-strength' : kind === 'exercise' ? 'bg-free' : 'bg-accent'}`} style={{ width: `${v.segmentProgress * 100}%` }} />
          </div>
          <p className="mt-2 h-6 text-center text-sm text-muted">
            {v.next ? (
              <>
                A seguir: <span className="text-ink">{v.next.label}</span> · {clock(v.next.durationMs / 1000)}
              </>
            ) : (
              'Último bloco'
            )}
          </p>
        </div>
      )}

      <footer className="flex flex-col gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {idle && (
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              apply(start(timeline, Date.now()));
            }}
            className="rounded-2xl bg-accent py-5 text-xl font-bold text-bg"
          >
            Iniciar
          </button>
        )}

        {active && (
          <>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                const t = Date.now();
                apply(state.status === 'running' ? pause(timeline, state, t) : resume(state, t));
              }}
              className="rounded-2xl bg-accent py-5 text-xl font-bold text-bg"
            >
              {state.status === 'running' ? 'Pausar' : 'Continuar'}
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => apply(addTime(timeline, state, 15_000, Date.now()))} className={control}>
                +15s
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = skip(timeline, state, Date.now());
                  apply(next);
                  if (next.status === 'finished') setFinishing(true);
                }}
                className={control}
              >
                Pular bloco
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Reiniciar o treino do começo?')) apply(start(timeline, Date.now()));
                }}
                className={control}
              >
                Reiniciar
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                apply(pause(timeline, state, Date.now()));
                setFinishing(true);
              }}
              className="py-2 text-sm text-muted underline"
            >
              Encerrar agora e registrar
            </button>
          </>
        )}

        {finished && (
          <>
            <button type="button" onClick={() => setFinishing(true)} className="rounded-2xl bg-accent py-5 text-xl font-bold text-bg">
              Registrar treino
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                apply(start(timeline, Date.now()));
              }}
              className="py-2 text-sm text-muted underline"
            >
              Fazer de novo
            </button>
          </>
        )}
      </footer>

      {finishing && (
        <FinishSheet
          template={template}
          timeline={timeline}
          timer={state}
          activeMs={v.activeMs}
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

interface FinishProps {
  template: FreeWorkoutTemplate;
  timeline: Segment[];
  timer: TimerState;
  activeMs: number;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Fechamento do treino livre. Os grupos vêm do circuito; se ele não tiver nenhum cadastrado,
 * o usuário precisa escolher ou digitar ao menos um antes de salvar.
 */
function FinishSheet({ template, timeline, timer, activeMs, onClose, onSaved }: FinishProps) {
  const today = useToday();
  const rounds = completedRounds(timeline, timer, template.rounds);
  const [date, setDate] = useState(today);
  const [duration, setDuration] = useState(() => String(Math.max(1, Math.round(activeMs / 60_000))));
  const [groups, setGroups] = useState<MuscleGroup[]>(() => freeLogDefaults(template));
  const [custom, setCustom] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const saving = useRef(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const log = buildFreeLog(template, timeline, timer, { date, durationMinutes: Number(duration), notes, groups, custom });
    const problem = validateMuscles(log);
    if (problem) {
      setError(problem);
      return;
    }
    // toque duplo em Salvar não pode gravar duas vezes
    if (saving.current) return;
    saving.current = true;
    await repos.logs.save(log);
    onSaved();
  }

  return (
    <Sheet title="Registrar treino" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          {template.name} · {rounds} de {template.rounds} {template.rounds === 1 ? 'série completa' : 'séries completas'}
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
          legend={
            template.defaultMuscleGroups.length
              ? 'Grupos musculares (vieram do circuito)'
              : 'Grupos musculares (este circuito não tem; escolha ao menos um)'
          }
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
