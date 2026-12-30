import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from './schema';
import { cardioStats, formatPace, frequencyStats, monthsIn, periodFor, shiftMonth, workoutsPerDay } from './stats';

let n = 0;
const log = (date: string, over: Partial<WorkoutLog> = {}): WorkoutLog => ({
  id: `s${++n}`,
  date,
  mode: 'strength',
  title: 'Treino',
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
  muscleGroups: ['Peito'],
  ...over,
});
const run = (date: string, km: number | undefined, minutes: number, over: Partial<WorkoutLog> = {}) =>
  log(date, { mode: 'cardio', cardioActivity: 'run_walk', distanceKm: km, durationMinutes: minutes, ...over });

describe('períodos', () => {
  it('mês, ano e últimos 12 meses', () => {
    expect(periodFor('month', { year: 2026, month: 1 }, '2026-06-10')).toMatchObject({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodFor('year', { year: 2026, month: 5 }, '2026-06-10')).toMatchObject({ from: '2026-01-01', to: '2026-12-31', label: '2026' });
    expect(periodFor('last12', { year: 2020, month: 0 }, '2026-06-10')).toMatchObject({ from: '2025-07-01', to: '2026-06-10' });
  });

  it('lista os meses do período e atravessa a virada do ano', () => {
    expect(monthsIn(periodFor('year', { year: 2026, month: 0 }, '2026-06-10'))).toHaveLength(12);
    const rolling = monthsIn(periodFor('last12', { year: 0, month: 0 }, '2027-02-15'));
    expect(rolling).toHaveLength(12);
    expect(rolling[0]).toEqual({ year: 2026, month: 2 });
    expect(rolling[11]).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
  });
});

describe('frequência', () => {
  const year = periodFor('year', { year: 2026, month: 0 }, '2026-01-28');

  it('conta dias, treinos e a média por semana só até hoje', () => {
    const logs = [log('2026-01-05'), log('2026-01-05', { mode: 'cardio' }), log('2026-01-07'), log('2026-02-01'), log('2025-12-31')];
    const stats = frequencyStats(logs, year, '2026-01-28');
    expect(stats.activeDays).toBe(2);
    expect(stats.workouts).toBe(3);
    expect(stats.elapsedDays).toBe(28);
    expect(stats.perWeek).toBeCloseTo(0.75);
    expect(stats.activeDayPercent).toBe(7);
    expect(stats.byMode).toEqual({ strength: 2, free: 0, cardio: 1 });
    // 05/01/2026 é segunda, 07/01 é quarta
    expect(stats.byWeekday).toEqual([0, 2, 0, 1, 0, 0, 0]);
    expect(workoutsPerDay(logs, year, '2026-01-28').get('2026-01-05')).toBe(2);
  });

  it('acha a maior sequência e a sequência atual', () => {
    const logs = ['2026-01-02', '2026-01-03', '2026-01-04', '2026-01-10', '2026-01-26', '2026-01-27'].map((d) => log(d));
    const today = frequencyStats(logs, year, '2026-01-28');
    expect(today.longestStreak).toBe(3);
    // hoje (28) ainda sem treino: vale a sequência que terminou ontem
    expect(today.currentStreak).toBe(2);
    expect(frequencyStats(logs, year, '2026-01-29').currentStreak).toBe(0);
    expect(frequencyStats([...logs, log('2026-01-28')], year, '2026-01-28').currentStreak).toBe(3);
  });

  it('resume por mês e ignora treinos excluídos', () => {
    const logs = [log('2026-01-05'), log('2026-01-05'), log('2026-01-20'), log('2026-02-03'), log('2026-02-04', { deletedAt: 'x' })];
    const stats = frequencyStats(logs, periodFor('year', { year: 2026, month: 0 }, '2026-12-31'), '2026-12-31');
    expect(stats.byMonth).toHaveLength(12);
    expect(stats.byMonth[0]).toMatchObject({ workouts: 3, days: 2 });
    expect(stats.byMonth[1]).toMatchObject({ workouts: 1, days: 1 });
  });

  it('período futuro fica zerado', () => {
    const stats = frequencyStats([log('2027-03-01')], periodFor('year', { year: 2027, month: 0 }, '2026-12-30'), '2026-12-30');
    expect(stats).toMatchObject({ activeDays: 0, workouts: 0, elapsedDays: 0, perWeek: 0, longestStreak: 0, currentStreak: 0 });
  });
});

describe('cardio', () => {
  const year = periodFor('year', { year: 2026, month: 0 }, '2026-12-31');

  it('velocidade média é a distância total sobre o tempo total', () => {
    // 5 km em 30 min (10 km/h) e 10 km em 75 min (8 km/h): média ponderada 15 km / 1,75 h
    const stats = cardioStats([run('2026-03-01', 5, 30), run('2026-03-08', 10, 75)], 'run_walk', year, '2026-12-31');
    expect(stats.avgSpeed).toBeCloseTo(15 / 1.75);
    expect(stats.pace).toBeCloseTo(105 / 15);
    expect(stats.totalKm).toBe(15);
    expect(stats.best?.speed).toBeCloseTo(10);
    expect(stats.slowest?.speed).toBeCloseTo(8);
    expect(stats.longest?.km).toBe(10);
    expect(stats.series.map((p) => p.date)).toEqual(['2026-03-01', '2026-03-08']);
  });

  it('sessão sem distância conta no tempo, não na velocidade', () => {
    const stats = cardioStats([run('2026-03-01', 6, 36), run('2026-03-02', undefined, 40)], 'run_walk', year, '2026-12-31');
    expect(stats.sessions).toBe(2);
    expect(stats.withoutDistance).toBe(1);
    expect(stats.totalMinutes).toBe(76);
    expect(stats.avgSpeed).toBeCloseTo(10);
  });

  it('separa corrida de bike e ignora outras modalidades', () => {
    const logs = [run('2026-03-01', 5, 30), run('2026-03-02', 20, 60, { cardioActivity: 'bike' }), log('2026-03-03')];
    expect(cardioStats(logs, 'run_walk', year, '2026-12-31').sessions).toBe(1);
    expect(cardioStats(logs, 'bike', year, '2026-12-31').avgSpeed).toBeCloseTo(20);
  });

  it('variação compara a segunda metade das sessões com a primeira', () => {
    // 8, 8, 10, 10 km/h → +25%
    const logs = [run('2026-01-01', 8, 60), run('2026-01-08', 8, 60), run('2026-01-15', 10, 60), run('2026-01-22', 10, 60)];
    const stats = cardioStats(logs, 'run_walk', year, '2026-12-31');
    expect(stats.trendPercent).toBeCloseTo(25);
    expect(stats.spread).toBeCloseTo(1);
    expect(cardioStats(logs.slice(0, 3), 'run_walk', year, '2026-12-31').trendPercent).toBeNull();
  });

  it('sem sessões devolve vazios, sem dividir por zero', () => {
    const stats = cardioStats([], 'bike', year, '2026-12-31');
    expect(stats).toMatchObject({ sessions: 0, totalKm: 0, avgSpeed: null, pace: null, best: null, spread: null, trendPercent: null });
  });

  it('formata o ritmo', () => {
    expect(formatPace(6.12)).toBe('6:07');
    expect(formatPace(5)).toBe('5:00');
  });
});
