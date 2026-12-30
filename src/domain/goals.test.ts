import { describe, expect, it } from 'vitest';
import { addDaysKey } from '../lib/date';
import { computeAnnualGoal, currentWeek, goalYearFor, summarizeDays, daysTrainedInMonth, weeklyConsistency } from './goals';
import type { WorkoutLog } from './schema';

let n = 0;
const log = (date: string, over: Partial<WorkoutLog> = {}): WorkoutLog => ({
  id: `l${++n}`,
  date,
  mode: 'free',
  title: 'Treino',
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
  muscleGroups: ['Core / Abdômen'],
  ...over,
});

/** `count` dias seguidos a partir de `start`. */
const streak = (start: string, count: number) => Array.from({ length: count }, (_, i) => log(addDaysKey(start, i)));

describe('summarizeDays', () => {
  it('junta os treinos do mesmo dia, suas modalidades e grupos', () => {
    const days = summarizeDays([
      log('2027-03-01', { mode: 'free', muscleGroups: ['Core / Abdômen'], customMuscleLabels: ['Antebraço'] }),
      log('2027-03-01', { mode: 'strength', muscleGroups: ['Peito', 'Core / Abdômen'] }),
      log('2027-03-02'),
    ]);
    const day = days.get('2027-03-01')!;
    expect(day.logs).toHaveLength(2);
    expect(day.modes).toEqual(['strength', 'free']);
    expect(day.allMuscleGroups.sort()).toEqual(['Antebraço', 'Core / Abdômen', 'Peito']);
    expect(day.countsTowardAnnualGoal).toBe(true);
    expect(days.size).toBe(2);
  });

  it('ignora logs excluídos', () => {
    const days = summarizeDays([log('2027-03-01', { deletedAt: '2027-03-02T00:00:00.000Z' })]);
    expect(days.size).toBe(0);
  });
});

describe('computeAnnualGoal', () => {
  it('sem treinos: tudo zerado e sem estimativa', () => {
    const goal = computeAnnualGoal([], 2027, '2027-02-10');
    expect(goal.totalActiveDays).toBe(0);
    expect(goal.currentWeeklyAverage).toBe(0);
    expect(goal.milestones.map((m) => m.target)).toEqual([50, 100, 150, 200, 250]);
    expect(goal.milestones.every((m) => !m.achieved && m.estimatedDate === undefined)).toBe(true);
    expect(goal.nextMilestone?.target).toBe(50);
    expect(goal.nextMilestone?.remainingDays).toBe(50);
  });

  it('conta dias únicos: dois treinos no mesmo dia valem um', () => {
    const goal = computeAnnualGoal([log('2027-01-05'), log('2027-01-05', { mode: 'strength' }), log('2027-01-06')], 2027, '2027-01-10');
    expect(goal.totalActiveDays).toBe(2);
  });

  it('considera só o ano civil pedido e ignora datas futuras e logs excluídos', () => {
    const logs = [
      log('2026-12-31'),
      log('2027-01-01'),
      log('2027-01-02', { deletedAt: '2027-01-03T00:00:00.000Z' }),
      log('2027-06-01'),
      log('2028-01-01'),
    ];
    expect(computeAnnualGoal(logs, 2027, '2027-01-14').totalActiveDays).toBe(1);
    expect(computeAnnualGoal(logs, 2027, '2027-12-31').totalActiveDays).toBe(2);
    expect(computeAnnualGoal(logs, 2026, '2027-01-14').totalActiveDays).toBe(1);
  });

  it('média semanal é a do ano até hoje', () => {
    // 8 dias de treino em 28 dias corridos = 2 por semana
    const logs = [1, 3, 8, 10, 15, 17, 22, 24].map((d) => log(`2027-01-${String(d).padStart(2, '0')}`));
    const goal = computeAnnualGoal(logs, 2027, '2027-01-28');
    expect(goal.currentWeeklyAverage).toBeCloseTo(2);
  });

  it('estima a data do próximo marco projetando a média do ano', () => {
    // 2 por semana, faltam 42 dias de treino para 50 → 21 semanas = 147 dias
    const logs = [1, 3, 8, 10, 15, 17, 22, 24].map((d) => log(`2027-01-${String(d).padStart(2, '0')}`));
    const goal = computeAnnualGoal(logs, 2027, '2027-01-28');
    expect(goal.nextMilestone?.remainingDays).toBe(42);
    expect(goal.nextMilestone?.estimatedDate).toBe(addDaysKey('2027-01-28', 147));
    // marcos maiores ficam cada vez mais longe
    const dates = goal.milestones.map((m) => m.estimatedDate!);
    expect([...dates].sort()).toEqual(dates);
  });

  it('marca o marco atingido com a data do 50º dia', () => {
    const logs = streak('2027-01-01', 60);
    const goal = computeAnnualGoal(logs, 2027, '2027-03-15');
    const [m50, m100] = goal.milestones;
    expect(m50.achieved).toBe(true);
    expect(m50.achievedAt).toBe('2027-02-19');
    expect(m50.remainingDays).toBe(0);
    expect(m50.completedDays).toBe(50);
    expect(m50.estimatedDate).toBeUndefined();
    expect(m100.achieved).toBe(false);
    expect(m100.completedDays).toBe(60);
    expect(m100.remainingDays).toBe(40);
    expect(goal.nextMilestone?.target).toBe(100);
  });

  it('registro retroativo muda a data em que o marco foi atingido', () => {
    const logs = streak('2027-02-01', 50);
    expect(computeAnnualGoal(logs, 2027, '2027-06-01').milestones[0].achievedAt).toBe('2027-03-22');
    const withOlder = [...logs, log('2027-01-10')];
    expect(computeAnnualGoal(withOlder, 2027, '2027-06-01').milestones[0].achievedAt).toBe('2027-03-21');
  });

  it('ano passado: média do ano inteiro e nenhuma estimativa', () => {
    const goal = computeAnnualGoal(streak('2027-01-01', 73), 2027, '2028-02-01');
    expect(goal.currentWeeklyAverage).toBeCloseTo((73 * 7) / 365);
    expect(goal.milestones[1].estimatedDate).toBeUndefined();
  });

  it('ano futuro: zerado', () => {
    const goal = computeAnnualGoal([log('2026-12-28')], 2027, '2026-12-28');
    expect(goal.totalActiveDays).toBe(0);
    expect(goal.currentWeeklyAverage).toBe(0);
  });

  it('todos os marcos atingidos: não há próximo', () => {
    const goal = computeAnnualGoal(streak('2027-01-01', 250), 2027, '2027-12-31');
    expect(goal.milestones.every((m) => m.achieved)).toBe(true);
    expect(goal.nextMilestone).toBeUndefined();
  });
});

describe('ano das metas', () => {
  it('antes de 2027 já mostra 2027; depois acompanha o ano corrente', () => {
    expect(goalYearFor('2026-12-29')).toBe(2027);
    expect(goalYearFor('2027-06-01')).toBe(2027);
    expect(goalYearFor('2028-01-01')).toBe(2028);
  });
});

describe('weeklyConsistency', () => {
  // 2027: 1º de janeiro é sexta. Semana 27/12–02/01 tem só 2 dias no ano e fica de fora.
  // Primeiras semanas cheias: 03–09/01, 10–16/01, 17–23/01.
  const days = (...list: string[]) => list.map((d) => log(d));

  it('antes de o ano começar não há semanas na conta', () => {
    expect(weeklyConsistency([], 2027, '2026-12-29')).toEqual({ weeksHit: 0, weeksCounted: 0, percent: null });
  });

  it('a ponta de janeiro com menos de 4 dias não conta', () => {
    const result = weeklyConsistency(days('2027-01-01', '2027-01-02'), 2027, '2027-01-03');
    expect(result).toEqual({ weeksHit: 0, weeksCounted: 0, percent: null });
  });

  it('conta semanas encerradas e quantas bateram 4 treinos', () => {
    const logs = days(
      '2027-01-03', '2027-01-04', '2027-01-06', '2027-01-08', // semana 1: 4 treinos
      '2027-01-11', '2027-01-12', '2027-01-13', // semana 2: 3 treinos
    );
    expect(weeklyConsistency(logs, 2027, '2027-01-17')).toEqual({ weeksHit: 1, weeksCounted: 2, percent: 50 });
  });

  it('conta treinos, não dias: dois no mesmo dia valem dois', () => {
    const logs = days('2027-01-04', '2027-01-04', '2027-01-05', '2027-01-05');
    expect(weeklyConsistency(logs, 2027, '2027-01-10').weeksHit).toBe(1);
  });

  it('a semana atual só entra quando já bateu o mínimo', () => {
    const week1 = days('2027-01-03', '2027-01-04', '2027-01-06', '2027-01-08');
    // quarta da semana 2 com 2 treinos: ainda não conta
    expect(weeklyConsistency([...week1, ...days('2027-01-10', '2027-01-11')], 2027, '2027-01-13')).toEqual({ weeksHit: 1, weeksCounted: 1, percent: 100 });
    // quarta da semana 2 já com 4 treinos: conta como atingida
    const early = days('2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13');
    expect(weeklyConsistency([...week1, ...early], 2027, '2027-01-13')).toEqual({ weeksHit: 2, weeksCounted: 2, percent: 100 });
  });

  it('ignora treinos excluídos, de outro ano e futuros', () => {
    const logs = [
      ...days('2027-01-03', '2027-01-04', '2027-01-05'),
      log('2027-01-06', { deletedAt: 'x' }),
      log('2027-01-09'), // futuro em relação a hoje
    ];
    expect(weeklyConsistency(logs, 2027, '2027-01-08').weeksHit).toBe(0);
    expect(weeklyConsistency(logs, 2027, '2027-01-10').weeksHit).toBe(1);
  });
});

describe('daysTrainedInMonth', () => {
  it('conta os dias treinados do mês: dois treinos no mesmo dia valem um, excluídos não contam', () => {
    const logs = [log('2027-01-31'), log('2027-02-01'), log('2027-02-01'), log('2027-02-15', { deletedAt: 'x' }), log('2027-03-01')];
    expect(daysTrainedInMonth(logs, '2027-02')).toBe(1);
    expect(daysTrainedInMonth(logs, '2027-01')).toBe(1);
    expect(daysTrainedInMonth(logs, '2027-04')).toBe(0);
  });
});

describe('currentWeek', () => {
  it('mostra de domingo a sábado, com os dias treinados e o total de treinos', () => {
    // 13/01/2027 é quarta; a semana vai de 10 (dom) a 16 (sáb)
    const logs = [log('2027-01-09'), log('2027-01-10'), log('2027-01-12'), log('2027-01-12'), log('2027-01-13', { deletedAt: 'x' })];
    const week = currentWeek(logs, '2027-01-13');
    expect(week.days.map((d) => d.date)).toEqual(['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16']);
    expect(week.days.map((d) => d.trained)).toEqual([true, false, true, false, false, false, false]);
    expect(week.days.map((d) => d.future)).toEqual([false, false, false, false, true, true, true]);
    expect(week.workouts).toBe(3);
  });
});
