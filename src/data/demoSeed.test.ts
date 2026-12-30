import { describe, expect, it } from 'vitest';
import { computeAnnualGoal } from '../domain/goals';
import { validateMuscles } from '../domain/logs';
import { cardioStats, frequencyStats, periodFor } from '../domain/stats';
import { GymDB } from './db';
import { generateDemoData, seedDemo } from './demoSeed';
import { createRepositories } from './repository';

describe('dados da demonstração', () => {
  const data = generateDemoData(2026);
  const year = periodFor('year', { year: 2026, month: 0 }, '2026-12-31');

  it('saem iguais toda vez', () => {
    expect(generateDemoData(2026)).toEqual(data);
  });

  it('formam um ano plausível: uns quatro treinos por semana, com pausas', () => {
    const stats = frequencyStats(data.logs, year, '2026-12-31');
    expect(stats.activeDays).toBeGreaterThan(170);
    expect(stats.activeDays).toBeLessThan(235);
    expect(stats.perWeek).toBeGreaterThan(3.3);
    expect(stats.perWeek).toBeLessThan(4.8);
    expect(stats.byMode.strength).toBeGreaterThan(stats.byMode.cardio);
    expect(stats.byMode.free).toBeGreaterThan(5);
    // as férias de julho aparecem como um buraco
    expect(data.logs.filter((l) => l.date >= '2026-07-11' && l.date <= '2026-07-24')).toHaveLength(0);
    const goal = computeAnnualGoal(data.logs, 2026, '2026-12-31');
    expect(goal.milestones.filter((m) => m.achieved).length).toBeGreaterThanOrEqual(3);
  });

  it('todo treino é válido e fica dentro do ano', () => {
    const ids = new Set(data.logs.map((l) => l.id));
    expect(ids.size).toBe(data.logs.length);
    for (const log of data.logs) {
      expect(log.date.startsWith('2026-')).toBe(true);
      expect(validateMuscles(log)).toBeNull();
      expect(log.durationMinutes).toBeGreaterThan(0);
      if (log.mode === 'strength') expect(data.routines.some((r) => r.id === log.strengthRoutineId)).toBe(true);
    }
  });

  it('a corrida fica mais rápida ao longo do ano', () => {
    const runs = cardioStats(data.logs, 'run_walk', year, '2026-12-31');
    expect(runs.series.length).toBeGreaterThan(25);
    expect(runs.avgSpeed).toBeGreaterThan(8);
    expect(runs.avgSpeed).toBeLessThan(11.5);
    expect(runs.trendPercent).toBeGreaterThan(5);
    expect(runs.withoutDistance).toBeGreaterThan(0);
    expect(cardioStats(data.logs, 'bike', year, '2026-12-31').series.length).toBeGreaterThan(8);
  });

  it('grava no banco da demonstração e recomeça limpo a cada entrada', async () => {
    const db = new GymDB(`demo-${Math.random()}`);
    const repos = createRepositories(() => db);
    await seedDemo(db, 2026);
    await repos.logs.save({ date: '2026-12-30', mode: 'free', title: 'extra', muscleGroups: ['Peito'] });
    expect(await repos.logs.list()).toHaveLength(data.logs.length + 1);
    await seedDemo(db, 2026);
    expect(await repos.logs.list()).toHaveLength(data.logs.length);
    expect(await repos.routines.list()).toHaveLength(3);
    // nada fica marcado para subir para a nuvem
    expect(await db.logs.where('dirty').equals(1).count()).toBe(0);
  });
});
