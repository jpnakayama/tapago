import { addDaysKey, dayOfYear, daysInYear, weekdayOfKey, yearOfKey } from '../lib/date';
import {
  MILESTONE_TARGETS,
  type AnnualGoalSummary,
  type CalendarDaySummary,
  type MilestoneProgress,
  type WorkoutLog,
  type WorkoutMode,
} from './schema';

/** Agrupa os logs por dia. Qualquer log salvo (não excluído) torna o dia válido para a meta. */
export function summarizeDays(logs: WorkoutLog[]): Map<string, CalendarDaySummary> {
  const byDay = new Map<string, WorkoutLog[]>();
  for (const log of logs) {
    if (log.deletedAt) continue;
    const list = byDay.get(log.date);
    if (list) list.push(log);
    else byDay.set(log.date, [log]);
  }

  const result = new Map<string, CalendarDaySummary>();
  for (const [date, dayLogs] of byDay) {
    dayLogs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const modes = (['strength', 'free', 'cardio'] as WorkoutMode[]).filter((m) => dayLogs.some((l) => l.mode === m));
    const groups = new Set<string>();
    for (const log of dayLogs) {
      log.muscleGroups.forEach((g) => groups.add(g));
      log.customMuscleLabels?.forEach((g) => groups.add(g));
    }
    result.set(date, {
      date,
      logs: dayLogs,
      modes,
      allMuscleGroups: [...groups],
      countsTowardAnnualGoal: dayLogs.length > 0,
    });
  }
  return result;
}

/**
 * Progresso dos marcos (50…250 dias) no ano civil.
 * A média semanal é a do ano inteiro até `today`; a data estimada projeta esse ritmo.
 * `today` no formato YYYY-MM-DD.
 */
export function computeAnnualGoal(logs: WorkoutLog[], year: number, today: string): AnnualGoalSummary {
  const activeDays = [...summarizeDays(logs).values()]
    .filter((d) => d.countsTowardAnnualGoal && yearOfKey(d.date) === year && d.date <= today)
    .map((d) => d.date)
    .sort();

  const total = activeDays.length;
  const todayYear = yearOfKey(today);
  const elapsedDays = todayYear < year ? 0 : todayYear > year ? daysInYear(year) : dayOfYear(today);
  const weeklyAverage = elapsedDays > 0 ? (total * 7) / elapsedDays : 0;
  const canEstimate = todayYear === year && weeklyAverage > 0;

  const milestones: MilestoneProgress[] = MILESTONE_TARGETS.map((target) => {
    const achieved = total >= target;
    const remainingDays = Math.max(0, target - total);
    return {
      target,
      completedDays: Math.min(total, target),
      achieved,
      achievedAt: achieved ? activeDays[target - 1] : undefined,
      remainingDays,
      estimatedDate:
        !achieved && canEstimate ? addDaysKey(today, Math.ceil((remainingDays * 7) / weeklyAverage)) : undefined,
    };
  });

  return {
    year,
    totalActiveDays: total,
    currentWeeklyAverage: weeklyAverage,
    milestones,
    nextMilestone: milestones.find((m) => !m.achieved),
  };
}

/** As metas anuais começam a valer neste ano; antes dele o app já mostra o ano de estreia. */
export const FIRST_GOAL_YEAR = 2027;

export const goalYearFor = (today: string, firstYear: number = FIRST_GOAL_YEAR): number =>
  Math.max(yearOfKey(today), firstYear);

export interface WeeklyConsistency {
  /** Semanas que atingiram o mínimo de treinos. */
  weeksHit: number;
  /** Semanas que já entram na conta. */
  weeksCounted: number;
  /** 0…100, ou null enquanto nenhuma semana entra na conta. */
  percent: number | null;
}

/**
 * Quantas semanas do ano tiveram ao menos `minWorkouts` treinos (conta treinos, não dias).
 * Semana vai de domingo a sábado, como no calendário. Entram na conta as semanas já encerradas;
 * a semana atual só entra quando já bateu o mínimo, para não derrubar o percentual no começo dela.
 * Semanas com menos de 4 dias dentro do ano (pontas de janeiro e dezembro) ficam de fora.
 */
export function weeklyConsistency(logs: WorkoutLog[], year: number, today: string, minWorkouts = 4): WeeklyConsistency {
  const perDay = new Map<string, number>();
  for (const log of logs) {
    if (log.deletedAt || yearOfKey(log.date) !== year || log.date > today) continue;
    perDay.set(log.date, (perDay.get(log.date) ?? 0) + 1);
  }

  let weeksHit = 0;
  let weeksCounted = 0;
  const firstDay = `${year}-01-01`;
  const lastDay = `${year}-12-31`;
  for (let start = addDaysKey(firstDay, -weekdayOfKey(firstDay)); start <= lastDay && start <= today; start = addDaysKey(start, 7)) {
    let daysInYearCount = 0;
    let workouts = 0;
    for (let i = 0; i < 7; i++) {
      const day = addDaysKey(start, i);
      if (yearOfKey(day) !== year) continue;
      daysInYearCount++;
      workouts += perDay.get(day) ?? 0;
    }
    if (daysInYearCount < 4) continue;
    const ended = addDaysKey(start, 6) < today;
    const hit = workouts >= minWorkouts;
    if (ended || hit) weeksCounted++;
    if (hit) weeksHit++;
  }
  return { weeksHit, weeksCounted, percent: weeksCounted ? Math.round((weeksHit / weeksCounted) * 100) : null };
}

/** Dias com ao menos um treino no mês `YYYY-MM` (conta dias, não treinos). */
export function daysTrainedInMonth(logs: WorkoutLog[], month: string): number {
  return new Set(logs.filter((l) => !l.deletedAt && l.date.startsWith(month)).map((l) => l.date)).size;
}

export interface WeekDay {
  date: string;
  trained: boolean;
  future: boolean;
}

/** A semana corrente, de domingo a sábado: quais dias tiveram treino e quantos treinos no total. */
export function currentWeek(logs: WorkoutLog[], today: string): { days: WeekDay[]; workouts: number } {
  const start = addDaysKey(today, -weekdayOfKey(today));
  const end = addDaysKey(start, 6);
  const inWeek = logs.filter((l) => !l.deletedAt && l.date >= start && l.date <= end && l.date <= today);
  const trained = new Set(inWeek.map((l) => l.date));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysKey(start, i);
    return { date, trained: trained.has(date), future: date > today };
  });
  return { days, workouts: inWeek.length };
}
