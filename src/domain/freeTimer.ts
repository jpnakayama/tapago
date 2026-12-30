import type { FreeWorkoutTemplate } from './schema';

/** Um trecho da linha do tempo do treino: preparação, exercício ou intervalo. */
export interface Segment {
  kind: 'prep' | 'exercise' | 'rest';
  label: string;
  durationMs: number;
  /** Série a que pertence (1…rounds); 0 na preparação. */
  round: number;
  instructions?: string;
  /** Descanso entre uma série e a próxima. */
  betweenRounds?: boolean;
}

export const DEFAULT_PREP_SECONDS = 5;

/** Desdobra o template em uma lista linear: cada série repete todos os blocos, na ordem. */
export function buildTimeline(
  template: Pick<FreeWorkoutTemplate, 'steps' | 'rounds' | 'restBetweenRoundsSeconds'>,
  prepSeconds: number = DEFAULT_PREP_SECONDS,
): Segment[] {
  const timeline: Segment[] = [];
  if (prepSeconds > 0) timeline.push({ kind: 'prep', label: 'Prepare-se', durationMs: prepSeconds * 1000, round: 0 });
  const between = template.restBetweenRoundsSeconds ?? 0;
  for (let round = 1; round <= template.rounds; round++) {
    for (const step of template.steps) {
      if (step.durationSeconds <= 0) continue;
      timeline.push({
        kind: step.type,
        label: step.label,
        durationMs: step.durationSeconds * 1000,
        round,
        instructions: step.instructions,
      });
    }
    if (between > 0 && round < template.rounds) {
      timeline.push({ kind: 'rest', label: 'Descanso entre séries', durationMs: between * 1000, round, betweenRounds: true });
    }
  }
  return timeline;
}

/**
 * Estado do timer. Nada aqui conta "ticks": quando está rodando guardamos o instante em que o
 * bloco atual termina (`endsAt`), então atrasos do navegador (aba em segundo plano, tela
 * bloqueada) não fazem o tempo se perder — basta recalcular com o relógio atual.
 */
export interface TimerState {
  status: 'idle' | 'running' | 'paused' | 'finished';
  index: number;
  /** Quando `running`: instante (ms) em que o bloco atual termina. */
  endsAt: number;
  /** Quando `paused` ou `idle`: quanto falta no bloco atual. */
  remainingMs: number;
  /** Tempo de treino já decorrido antes do trecho em execução (não conta pausas). */
  activeMs: number;
  /** Quando `running`: instante em que o trecho atual de execução começou. */
  runningSince: number;
}

export function createTimer(timeline: Segment[]): TimerState {
  return { status: 'idle', index: 0, endsAt: 0, remainingMs: timeline[0]?.durationMs ?? 0, activeMs: 0, runningSince: 0 };
}

export function start(timeline: Segment[], now: number): TimerState {
  if (timeline.length === 0) return { ...createTimer(timeline), status: 'finished' };
  return { status: 'running', index: 0, endsAt: now + timeline[0].durationMs, remainingMs: 0, activeMs: 0, runningSince: now };
}

/** Avança o estado até `now`, atravessando quantos blocos forem necessários. */
export function tick(timeline: Segment[], state: TimerState, now: number): TimerState {
  if (state.status !== 'running' || now < state.endsAt) return state;
  let { index, endsAt } = state;
  while (now >= endsAt) {
    if (index >= timeline.length - 1) {
      return {
        status: 'finished',
        index: timeline.length - 1,
        endsAt: 0,
        remainingMs: 0,
        activeMs: state.activeMs + (endsAt - state.runningSince),
        runningSince: 0,
      };
    }
    index++;
    // O próximo bloco começa exatamente onde o anterior terminou, não "agora".
    endsAt += timeline[index].durationMs;
  }
  return { ...state, index, endsAt };
}

export function pause(timeline: Segment[], state: TimerState, now: number): TimerState {
  const current = tick(timeline, state, now);
  if (current.status !== 'running') return current;
  return {
    ...current,
    status: 'paused',
    remainingMs: current.endsAt - now,
    endsAt: 0,
    activeMs: current.activeMs + (now - current.runningSince),
    runningSince: 0,
  };
}

export function resume(state: TimerState, now: number): TimerState {
  if (state.status !== 'paused') return state;
  return { ...state, status: 'running', endsAt: now + state.remainingMs, remainingMs: 0, runningSince: now };
}

/** Soma tempo ao bloco atual (ex.: +15s). */
export function addTime(timeline: Segment[], state: TimerState, ms: number, now: number): TimerState {
  const current = tick(timeline, state, now);
  if (current.status === 'running') return { ...current, endsAt: current.endsAt + ms };
  if (current.status === 'paused') return { ...current, remainingMs: current.remainingMs + ms };
  return current;
}

/** Pula para o próximo bloco, que começa do zero; no último bloco, encerra. */
export function skip(timeline: Segment[], state: TimerState, now: number): TimerState {
  const current = tick(timeline, state, now);
  if (current.status !== 'running' && current.status !== 'paused') return current;
  const running = current.status === 'running';
  const activeMs = running ? current.activeMs + (now - current.runningSince) : current.activeMs;
  if (current.index >= timeline.length - 1) {
    return { status: 'finished', index: current.index, endsAt: 0, remainingMs: 0, activeMs, runningSince: 0 };
  }
  const index = current.index + 1;
  const duration = timeline[index].durationMs;
  return running
    ? { status: 'running', index, endsAt: now + duration, remainingMs: 0, activeMs, runningSince: now }
    : { status: 'paused', index, endsAt: 0, remainingMs: duration, activeMs, runningSince: 0 };
}

export interface TimerView {
  segment: Segment | undefined;
  next: Segment | undefined;
  remainingMs: number;
  /** Tempo que falta no treino inteiro. */
  totalRemainingMs: number;
  /** Tempo de treino decorrido, sem contar pausas. */
  activeMs: number;
  /** 0…1 do bloco atual. */
  segmentProgress: number;
}

export function view(timeline: Segment[], state: TimerState, now: number): TimerView {
  const segment = timeline[state.index];
  const finished = state.status === 'finished';
  const remainingMs = finished ? 0 : state.status === 'running' ? Math.max(0, state.endsAt - now) : state.remainingMs;
  const after = finished ? 0 : timeline.slice(state.index + 1).reduce((sum, s) => sum + s.durationMs, 0);
  const activeMs = state.status === 'running' ? state.activeMs + (now - state.runningSince) : state.activeMs;
  return {
    segment,
    next: finished ? undefined : timeline[state.index + 1],
    remainingMs,
    totalRemainingMs: remainingMs + after,
    activeMs,
    segmentProgress: segment && !finished ? Math.min(1, Math.max(0, 1 - remainingMs / segment.durationMs)) : 1,
  };
}

/** O que a voz diz ao entrar em um bloco: o nome do exercício, ou o descanso e o que vem depois. */
export function announcement(timeline: Segment[], state: TimerState): string | null {
  if (state.status === 'finished') return 'Treino concluído';
  const segment = timeline[state.index];
  if (!segment) return null;
  if (segment.kind === 'exercise') return segment.label;
  const nextExercise = timeline.slice(state.index + 1).find((s) => s.kind === 'exercise');
  const lead = segment.kind === 'prep' ? 'Prepare-se' : 'Descanso';
  return nextExercise ? `${lead}. A seguir, ${nextExercise.label}` : lead;
}

/** Séries completas até o ponto em que o treino está. */
export function completedRounds(timeline: Segment[], state: TimerState, totalRounds: number): number {
  if (state.status === 'finished') return totalRounds;
  const round = timeline[state.index]?.round ?? 0;
  return Math.max(0, round - 1);
}

export interface PlannedTone {
  /** Segundos a partir de agora. */
  at: number;
  frequency: number;
  duration: number;
}

const COUNTDOWN = { frequency: 660, duration: 0.12 };

/**
 * Bips a partir do ponto atual: contagem 3-2-1 antes de cada troca, tom agudo ao começar
 * exercício, grave ao começar intervalo e três notas no final.
 * `segments` limita quantos blocos entram no plano. O timer agenda um bloco por vez, porque o
 * relógio do áudio se afasta do relógio da tela com o tempo e um plano longo sai de sincronia.
 */
export function planTones(timeline: Segment[], index: number, remainingMs: number, segments = Infinity): PlannedTone[] {
  const tones: PlannedTone[] = [];
  let boundary = remainingMs / 1000; // fim do bloco `i`, em segundos a partir de agora
  const last = Math.min(timeline.length, index + segments);
  for (let i = index; i < last; i++) {
    if (i > index) boundary += timeline[i].durationMs / 1000;
    const available = i === index ? remainingMs / 1000 : timeline[i].durationMs / 1000;
    for (const before of [3, 2, 1]) {
      if (available > before) tones.push({ at: boundary - before, ...COUNTDOWN });
    }
    const next = timeline[i + 1];
    if (!next) {
      tones.push({ at: boundary, frequency: 880, duration: 0.18 });
      tones.push({ at: boundary + 0.22, frequency: 1100, duration: 0.18 });
      tones.push({ at: boundary + 0.44, frequency: 1320, duration: 0.6 });
    } else {
      tones.push({ at: boundary, frequency: next.kind === 'exercise' ? 1320 : 440, duration: 0.45 });
    }
  }
  return tones;
}
