import { describe, expect, it } from 'vitest';
import { addTime, announcement, buildTimeline, completedRounds, createTimer, pause, planTones, resume, skip, start, tick, view } from './freeTimer';
import type { FreeTimerStep } from './schema';

const steps: FreeTimerStep[] = [
  { id: '1', type: 'exercise', label: 'Exercício 1', durationSeconds: 120 },
  { id: '2', type: 'rest', label: 'Intervalo', durationSeconds: 10 },
  { id: '3', type: 'exercise', label: 'Exercício 2', durationSeconds: 30 },
  { id: '4', type: 'rest', label: 'Intervalo', durationSeconds: 10 },
];
// exemplo do escopo: 120s / 10s / 30s / 10s × 3 séries
const asymmetric = { steps, rounds: 3, restBetweenRoundsSeconds: 0 };
const s = (seconds: number) => seconds * 1000;
const T0 = 1_000_000;

describe('buildTimeline', () => {
  it('repete os blocos assimétricos em cada série, na ordem', () => {
    const timeline = buildTimeline(asymmetric, 0);
    expect(timeline).toHaveLength(12);
    expect(timeline.slice(0, 5).map((x) => [x.label, x.durationMs / 1000, x.round])).toEqual([
      ['Exercício 1', 120, 1],
      ['Intervalo', 10, 1],
      ['Exercício 2', 30, 1],
      ['Intervalo', 10, 1],
      ['Exercício 1', 120, 2],
    ]);
    expect(timeline.reduce((sum, x) => sum + x.durationMs, 0)).toBe(s(170 * 3));
  });

  it('inclui preparação e descanso entre séries (menos depois da última)', () => {
    const timeline = buildTimeline({ steps: steps.slice(0, 1), rounds: 3, restBetweenRoundsSeconds: 30 }, 5);
    expect(timeline.map((x) => x.kind)).toEqual(['prep', 'exercise', 'rest', 'exercise', 'rest', 'exercise']);
    expect(timeline.filter((x) => x.betweenRounds)).toHaveLength(2);
  });

  it('ignora blocos com duração zero', () => {
    const timeline = buildTimeline({ steps: [{ ...steps[0], durationSeconds: 0 }, steps[1]], rounds: 1 }, 0);
    expect(timeline).toHaveLength(1);
  });
});

describe('motor do timer', () => {
  const timeline = buildTimeline(asymmetric, 0);

  it('começa parado no primeiro bloco', () => {
    const v = view(timeline, createTimer(timeline), T0);
    expect(v.segment?.label).toBe('Exercício 1');
    expect(v.remainingMs).toBe(s(120));
    expect(v.totalRemainingMs).toBe(s(510));
  });

  it('conta pelo relógio, não por ticks', () => {
    const state = start(timeline, T0);
    expect(view(timeline, state, T0 + s(45)).remainingMs).toBe(s(75));
    // nenhum tick foi chamado no meio: o resultado depende só do instante consultado
    expect(view(timeline, tick(timeline, state, T0 + s(119.9)), T0 + s(119.9)).remainingMs).toBeCloseTo(100);
  });

  it('troca de bloco exatamente no limite e carrega o atraso para o próximo', () => {
    let state = start(timeline, T0);
    state = tick(timeline, state, T0 + s(120));
    expect(state.index).toBe(1);
    // tick atrasado em 4s: o intervalo de 10s já consumiu 4s
    state = tick(timeline, start(timeline, T0), T0 + s(124));
    expect(state.index).toBe(1);
    expect(view(timeline, state, T0 + s(124)).remainingMs).toBe(s(6));
  });

  it('voltar do segundo plano depois de muito tempo cai no bloco certo', () => {
    // 200s depois: 120 + 10 + 30 + 10 = 170 → 30s dentro do Exercício 1 da série 2
    const at = T0 + s(200);
    const state = tick(timeline, start(timeline, T0), at);
    const v = view(timeline, state, at);
    expect(state.index).toBe(4);
    expect(v.segment).toMatchObject({ label: 'Exercício 1', round: 2 });
    expect(v.remainingMs).toBe(s(90));
    expect(v.totalRemainingMs).toBe(s(510 - 200));
    expect(completedRounds(timeline, state, 3)).toBe(1);
  });

  it('termina quando o tempo total passa, mesmo com um único tick', () => {
    const state = tick(timeline, start(timeline, T0), T0 + s(9999));
    expect(state.status).toBe('finished');
    expect(state.activeMs).toBe(s(510));
    expect(completedRounds(timeline, state, 3)).toBe(3);
    expect(view(timeline, state, T0 + s(9999)).totalRemainingMs).toBe(0);
  });

  it('pausa congela o tempo e retomar continua de onde parou', () => {
    let state = start(timeline, T0);
    state = pause(timeline, state, T0 + s(50));
    expect(state.status).toBe('paused');
    expect(view(timeline, state, T0 + s(500)).remainingMs).toBe(s(70));
    expect(tick(timeline, state, T0 + s(500))).toBe(state);

    state = resume(state, T0 + s(500));
    expect(view(timeline, state, T0 + s(510)).remainingMs).toBe(s(60));
    // tempo ativo não conta os 450s de pausa
    expect(view(timeline, state, T0 + s(510)).activeMs).toBe(s(60));
  });

  it('+15s estende só o bloco atual, rodando ou pausado', () => {
    let state = addTime(timeline, start(timeline, T0), s(15), T0 + s(10));
    expect(view(timeline, state, T0 + s(10)).remainingMs).toBe(s(125));
    expect(view(timeline, state, T0 + s(10)).totalRemainingMs).toBe(s(510 - 10 + 15));
    expect(tick(timeline, state, T0 + s(134)).index).toBe(0);
    expect(tick(timeline, state, T0 + s(135)).index).toBe(1);

    state = addTime(timeline, pause(timeline, start(timeline, T0), T0 + s(10)), s(15), T0 + s(20));
    expect(state.remainingMs).toBe(s(125));
  });

  it('pular bloco começa o próximo do zero', () => {
    let state = skip(timeline, start(timeline, T0), T0 + s(30));
    expect(state.index).toBe(1);
    expect(view(timeline, state, T0 + s(30)).remainingMs).toBe(s(10));

    state = skip(timeline, pause(timeline, state, T0 + s(32)), T0 + s(40));
    expect(state).toMatchObject({ status: 'paused', index: 2, remainingMs: s(30) });
  });

  it('pular o último bloco encerra o treino', () => {
    const short = buildTimeline({ steps: steps.slice(0, 2), rounds: 1 }, 0);
    let state = skip(short, start(short, T0), T0 + s(5));
    state = skip(short, state, T0 + s(8));
    expect(state.status).toBe('finished');
    expect(state.activeMs).toBe(s(8));
  });

  it('reiniciar volta ao primeiro bloco', () => {
    const state = start(timeline, T0 + s(300));
    expect(view(timeline, state, T0 + s(300))).toMatchObject({ remainingMs: s(120), totalRemainingMs: s(510), activeMs: 0 });
  });
});

describe('planTones', () => {
  it('agenda contagem 3-2-1 e o tom de cada troca até o fim', () => {
    const timeline = buildTimeline({ steps: steps.slice(0, 2), rounds: 1 }, 0); // 120s exercício + 10s intervalo
    const tones = planTones(timeline, 0, s(120));
    expect(tones.map((t) => t.at)).toEqual([117, 118, 119, 120, 127, 128, 129, 130, 130.22, 130.44]);
    expect(tones[3].frequency).toBe(440); // entra intervalo: grave
  });

  it('entrar em exercício toca agudo; bloco curto não tem contagem que não cabe', () => {
    const timeline = buildTimeline({ steps: [{ ...steps[1], durationSeconds: 2 }, steps[0]], rounds: 1 }, 0);
    const tones = planTones(timeline, 0, s(2));
    expect(tones.slice(0, 2)).toEqual([
      { at: 1, frequency: 660, duration: 0.12 },
      { at: 2, frequency: 1320, duration: 0.45 },
    ]);
  });

  it('retomando no meio de um bloco usa só o tempo que falta', () => {
    const timeline = buildTimeline({ steps: steps.slice(0, 2), rounds: 1 }, 0);
    const tones = planTones(timeline, 0, s(2.5));
    expect(tones.map((t) => t.at).slice(0, 3)).toEqual([0.5, 1.5, 2.5]);
  });
});

describe('um bloco por vez', () => {
  it('limitar o plano ao bloco atual não inclui os bips dos seguintes', () => {
    const timeline = buildTimeline(asymmetric, 0);
    const tones = planTones(timeline, 0, s(120), 1);
    expect(tones.map((t) => t.at)).toEqual([117, 118, 119, 120]);
    // no último bloco, o plano de um só bloco termina com as três notas finais
    const last = timeline.length - 1;
    expect(planTones(timeline, last, s(10), 1).map((t) => t.at)).toEqual([7, 8, 9, 10, 10.22, 10.44]);
  });

  it('replanejar a cada bloco pelo relógio da tela não acumula atraso', () => {
    // mesmo que cada troca seja percebida 80 ms atrasada, o bip de cada bloco cai no fim real dele
    const timeline = buildTimeline(asymmetric, 0);
    let state = start(timeline, T0);
    for (let i = 0; i < 6; i++) {
      const realEnd = state.endsAt;
      const noticedAt = realEnd + 80;
      state = tick(timeline, state, noticedAt);
      const plan = planTones(timeline, state.index, state.endsAt - noticedAt, 1);
      const transition = plan.find((t) => t.duration === 0.45)!;
      expect(noticedAt + transition.at * 1000).toBeCloseTo(state.endsAt);
    }
  });
});

describe('anúncio por voz', () => {
  const timeline = buildTimeline({ steps: steps.slice(0, 2), rounds: 2 }, 5);

  it('na preparação e no descanso diz o que vem a seguir', () => {
    expect(announcement(timeline, start(timeline, T0))).toBe('Prepare-se. A seguir, Exercício 1');
    const rest = tick(timeline, start(timeline, T0), T0 + s(5 + 121));
    expect(timeline[rest.index].kind).toBe('rest');
    expect(announcement(timeline, rest)).toBe('Descanso. A seguir, Exercício 1');
  });

  it('no exercício diz o nome; no último descanso só "Descanso"; no fim, que concluiu', () => {
    expect(announcement(timeline, tick(timeline, start(timeline, T0), T0 + s(6)))).toBe('Exercício 1');
    const lastRest = tick(timeline, start(timeline, T0), T0 + s(5 + 130 + 121));
    expect(announcement(timeline, lastRest)).toBe('Descanso');
    expect(announcement(timeline, tick(timeline, start(timeline, T0), T0 + s(999)))).toBe('Treino concluído');
  });
});
