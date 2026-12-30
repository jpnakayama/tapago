import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repos } from '../../data/repository';
import {
  addTime,
  announcement,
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
import { useTheme } from '../../lib/theme';
import { speak, stopSpeaking } from '../../lib/voice';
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
        <button type="button" onClick={() => navigate('/livre')} className="btn btn-quiet mt-4">
          Voltar
        </button>
      </main>
    );
  }
  return <Timer key={`${template.id}:${template.updatedAt}`} template={template} />;
}

const KIND_LABEL: Record<Segment['kind'], string> = { prep: 'Preparar', exercise: 'Exercício', rest: 'Descanso' };
/** Cor de cada tipo de bloco: como texto (Arena) e como fundo do cartão (Rotina). */
const KIND_TEXT: Record<Segment['kind'], string> = { prep: 'text-ink', exercise: 'text-free', rest: 'text-strength' };
const KIND_CARD: Record<Segment['kind'], string> = { prep: 'bg-ink', exercise: 'bg-free', rest: 'bg-strength' };
/** Tom que sobe pela tela da Arena conforme o bloco avança. */
const KIND_FILL: Record<Segment['kind'], string> = { prep: 'bg-ink/10', exercise: 'bg-free/25', rest: 'bg-strength/25' };

/** Timer em tela cheia. Todo o tempo vem do motor por timestamp; aqui só se desenha e se agenda o som. */
function Timer({ template }: { template: FreeWorkoutTemplate }) {
  const navigate = useNavigate();
  const theme = useTheme();
  const timeline = useMemo(() => buildTimeline(template), [template]);
  const [state, setState] = useState<TimerState>(() => createTimer(timeline));
  const [now, setNow] = useState(() => Date.now());
  const [finishing, setFinishing] = useState(false);
  const stateRef = useRef(state);
  const pendingTones = useRef<(() => void)[]>([]);
  const lastSync = useRef(0);

  useWakeLock(state.status === 'running' || state.status === 'paused');

  function cancelTones() {
    pendingTones.current.forEach((cancel) => cancel());
    pendingTones.current = [];
  }

  /**
   * Agenda só os bips do bloco atual, medindo o que falta pelo relógio da tela. Agendar o treino
   * inteiro de uma vez deixava os bips atrasados: o relógio do áudio não anda igual ao da tela.
   */
  function scheduleCurrent(next: TimerState) {
    if (next.status !== 'running') return;
    lastSync.current = Date.now();
    pendingTones.current.push(scheduleTones(planTones(timeline, next.index, next.endsAt - lastSync.current, 1)));
  }

  /** Descarta o que estava agendado e refaz os bips do bloco atual. */
  function reschedule(next: TimerState) {
    cancelTones();
    scheduleCurrent(next);
  }

  const announce = (next: TimerState) => {
    const text = announcement(timeline, next);
    if (text) speak(text);
  };

  function commit(next: TimerState) {
    stateRef.current = next;
    setState(next);
    setNow(Date.now());
  }

  /** Ação do usuário: muda o estado e refaz o plano de som. Trocar de bloco também é anunciado. */
  function apply(next: TimerState) {
    const moved = next.index !== stateRef.current.index || next.status === 'finished' || stateRef.current.status === 'idle';
    commit(next);
    reschedule(next);
    if (moved && next.status !== 'paused') announce(next);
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
        // Não cancela nada aqui: o tom da troca, agendado pelo bloco anterior, ainda está tocando.
        scheduleCurrent(next);
        announce(next);
        if (next.status === 'finished') setFinishing(true);
      } else {
        // Em blocos longos, realinha os bips a cada 10 s, longe da contagem final.
        if (t - lastSync.current > 10_000 && current.endsAt - t > 4_000) reschedule(current);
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

  useEffect(
    () => () => {
      cancelTones();
      stopSpeaking();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const v = view(timeline, state, now);
  const segment = v.segment;
  const idle = state.status === 'idle';
  const finished = state.status === 'finished';
  const active = state.status === 'running' || state.status === 'paused';
  const secondsLeft = Math.ceil(v.remainingMs / 1000);
  const kind = segment?.kind ?? 'prep';

  function exit() {
    if (active && !window.confirm('Sair do timer? O treino em andamento será perdido.')) return;
    cancelTones();
    stopSpeaking();
    navigate('/livre');
  }

  const arena = theme === 'arena';
  const paused = state.status === 'paused';
  // No descanso e na preparação, o destaque vai para o que vem a seguir.
  const upNext = !finished && kind !== 'exercise' ? v.next : undefined;
  const fill = active ? v.segmentProgress * 100 : 0;
  const time = secondsLeft >= 60 ? clock(secondsLeft) : String(secondsLeft);
  const long = secondsLeft >= 60;
  const roundText = segment && segment.round > 0 ? `Série ${segment.round} de ${template.rounds} · ` : '';
  const totalText = `${roundText}falta ${clock(Math.ceil(v.totalRemainingMs / 1000))}`;
  const doneText = `${clock(Math.round(v.activeMs / 1000))} de treino`;

  const begin = () => {
    unlockAudio();
    apply(start(timeline, Date.now()));
  };
  const toggle = () => {
    unlockAudio();
    const t = Date.now();
    apply(state.status === 'running' ? pause(timeline, state, t) : resume(state, t));
  };
  const addSeconds = () => apply(addTime(timeline, state, 15_000, Date.now()));
  const skipBlock = () => {
    const next = skip(timeline, state, Date.now());
    apply(next);
    if (next.status === 'finished') setFinishing(true);
  };
  const restart = () => {
    if (window.confirm('Reiniciar o treino do começo?')) apply(start(timeline, Date.now()));
  };
  const endNow = () => {
    apply(pause(timeline, state, Date.now()));
    setFinishing(true);
  };

  const primaryLabel = idle ? 'Iniciar' : finished ? 'Registrar treino' : state.status === 'running' ? 'Pausar' : 'Continuar';
  const primaryAction = idle ? begin : finished ? () => setFinishing(true) : toggle;
  const secondary = [
    { label: '+15s', run: addSeconds },
    { label: 'Pular', run: skipBlock },
    { label: 'Reiniciar', run: restart },
  ];
  const nextUp = v.next ? `${v.next.label} · ${clock(v.next.durationMs / 1000)}` : 'Último bloco';

  const finishSheet = finishing && (
    <FinishSheet
      template={template}
      timeline={timeline}
      timer={state}
      activeMs={v.activeMs}
      onClose={() => setFinishing(false)}
      onSaved={() => {
        cancelTones();
        navigate('/', { replace: true });
      }}
    />
  );
  const footerLinks = (
    <>
      {active && (
        <button type="button" onClick={endNow} className="py-1 text-sm text-muted underline">
          Encerrar agora e registrar
        </button>
      )}
      {finished && (
        <button type="button" onClick={begin} className="py-1 text-sm text-muted underline">
          Fazer de novo
        </button>
      )}
    </>
  );

  // Arena: fundo preto, número na cor do bloco e uma barra com todos os blocos do treino.
  if (arena) {
    const tone = finished ? 'text-accent' : KIND_TEXT[kind];
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div
          aria-hidden
          className={`pointer-events-none fixed inset-x-0 bottom-0 -z-10 transition-[height] duration-150 ease-linear ${KIND_FILL[kind]}`}
          style={{ height: `${fill}%` }}
        />
        <header className="flex items-center justify-between gap-3">
          <button type="button" onClick={exit} aria-label="Sair do timer" className="grid size-11 place-items-center border border-line text-xl">
            ✕
          </button>
          <p className="display truncate text-sm font-medium text-muted">{finished ? template.name : totalText}</p>
        </header>

        <div className="flex h-3 items-end gap-0.5" aria-hidden>
          {timeline.map((s, i) => {
            const done = finished || i < state.index;
            const current = !finished && !idle && i === state.index;
            return (
              <span
                key={i}
                className={`flex-1 ${s.kind === 'exercise' ? 'h-3' : 'h-1.5'} ${current ? 'bg-ink' : done ? 'bg-free' : 'bg-surface-2'}`}
              />
            );
          })}
        </div>

        <section className="flex flex-1 flex-col items-center justify-center text-center">
          {finished ? (
            <>
              <p className="display text-7xl text-accent">Concluído</p>
              <p className="mt-2 text-muted">{doneText}</p>
            </>
          ) : (
            <>
              <p className={`display text-base ${tone}`}>{paused ? 'Pausado' : KIND_LABEL[kind]}</p>
              {!upNext && <h1 className="display text-4xl leading-[1.05]">{segment?.label}</h1>}
              <p
                role="timer"
                aria-live="off"
                className={`display tabular-nums ${tone} ${long ? 'text-[7.5rem] leading-none' : upNext ? 'text-[10rem] leading-[0.86]' : 'text-[13rem] leading-[0.86]'}`}
              >
                {time}
              </p>
              {upNext && (
                <div className="mt-3 w-full border-t border-line pt-3">
                  <p className="display text-sm font-medium text-muted">A seguir · {clock(upNext.durationMs / 1000)}</p>
                  <h1 className="display text-5xl leading-[1.02]">{upNext.label}</h1>
                  {upNext.instructions && <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{upNext.instructions}</p>}
                </div>
              )}
              {!upNext && segment?.instructions && <p className="max-w-xs text-sm text-muted">{segment.instructions}</p>}
            </>
          )}
        </section>

        {!finished && !upNext && (
          <p className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
            <span className="display text-sm font-medium text-muted">A seguir</span>
            <span className="display truncate text-lg">{nextUp}</span>
          </p>
        )}

        <button type="button" onClick={primaryAction} className="display bg-accent py-4 text-2xl text-bg active:opacity-80">
          {primaryLabel}
        </button>
        {active && (
          <div className="grid grid-cols-3 gap-1.5">
            {secondary.map((b) => (
              <button key={b.label} type="button" onClick={b.run} className="display border border-line py-3 active:bg-surface-2">
                {b.label}
              </button>
            ))}
          </div>
        )}
        {footerLinks}
        {finishSheet}
      </main>
    );
  }

  // Rotina: o bloco atual num cartão cheio que muda de cor, com barra de progresso.
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3">
        <button type="button" onClick={exit} aria-label="Sair do timer" className="grid size-11 place-items-center rounded-full bg-surface text-lg">
          ✕
        </button>
        <p className="truncate text-sm text-muted">{finished ? template.name : totalText}</p>
      </header>

      <section
        className={`relative flex flex-1 flex-col justify-between overflow-hidden rounded-3xl p-5 text-bg transition-colors duration-300 ${finished ? 'bg-accent' : KIND_CARD[kind]}`}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 bg-ink/25 transition-[height] duration-150 ease-linear"
          style={{ height: `${fill}%` }}
        />
        <div className="relative flex items-center justify-between gap-3 text-sm">
          <span className="rounded-full bg-bg px-3 py-1 font-semibold text-ink">
            {finished ? 'Concluído' : paused ? 'Pausado' : KIND_LABEL[kind]}
          </span>
          {!finished && (
            <span className="text-bg/80">
              bloco {state.index + 1} de {timeline.length}
            </span>
          )}
        </div>
        <div className="relative text-center">
          {finished ? (
            <>
              <p className="display text-6xl leading-none">Boa!</p>
              <p className="mt-2">{doneText}</p>
            </>
          ) : (
            <>
              <p
                role="timer"
                aria-live="off"
                className={`display tabular-nums ${long ? 'text-8xl leading-none' : upNext ? 'text-[8rem] leading-[0.9]' : 'text-[10rem] leading-[0.9]'}`}
              >
                {time}
              </p>
              {upNext ? (
                <div className="mx-auto mt-3 max-w-xs rounded-2xl bg-bg px-4 py-3 text-ink">
                  <p className="text-sm text-muted">A seguir · {clock(upNext.durationMs / 1000)}</p>
                  <h1 className="display text-3xl leading-tight">{upNext.label}</h1>
                  {upNext.instructions && <p className="mt-1 text-sm text-muted">{upNext.instructions}</p>}
                </div>
              ) : (
                <>
                  <h1 className="display text-2xl leading-tight">{segment?.label}</h1>
                  {segment?.instructions && <p className="mx-auto mt-1 max-w-xs text-sm text-bg/80">{segment.instructions}</p>}
                </>
              )}
            </>
          )}
        </div>
        <div />
      </section>

      {!finished && !upNext && (
        <p className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3">
          <span className="text-sm text-muted">A seguir</span>
          <span className="truncate font-semibold">{nextUp}</span>
        </p>
      )}

      <button type="button" onClick={primaryAction} className="rounded-full bg-ink py-4 text-lg font-semibold text-bg active:opacity-80">
        {primaryLabel}
      </button>
      {active && (
        <div className="grid grid-cols-3 gap-2">
          {secondary.map((b) => (
            <button key={b.label} type="button" onClick={b.run} className="rounded-full bg-surface py-3 text-sm font-medium active:opacity-70">
              {b.label}
            </button>
          ))}
        </div>
      )}
      {footerLinks}
      {finishSheet}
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
        <button type="submit" className="btn btn-primary">
          Salvar treino
        </button>
      </form>
    </Sheet>
  );
}
