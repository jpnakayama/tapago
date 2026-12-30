import { addDaysKey, daysInMonth, formatDateKey, keyToUtc, monthKey, weekdayOfKey } from '../lib/date';
import type { CardioActivity, WorkoutLog, WorkoutMode } from './schema';

export type PeriodKind = 'month' | 'year' | 'last12';

export interface MonthRef {
  year: number;
  /** 0 a 11 */
  month: number;
}

export interface Period {
  kind: PeriodKind;
  from: string;
  to: string;
  label: string;
}

const monthOfKey = (key: string): MonthRef => ({ year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) - 1 });

export function shiftMonth(ref: MonthRef, delta: number): MonthRef {
  const index = ref.year * 12 + ref.month + delta;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}

/** Intervalo de datas de cada visão: um mês, um ano civil, ou os últimos 12 meses até hoje. */
export function periodFor(kind: PeriodKind, anchor: MonthRef, today: string): Period {
  if (kind === 'month') {
    const from = monthKey(anchor.year, anchor.month, 1);
    return {
      kind,
      from,
      to: monthKey(anchor.year, anchor.month, daysInMonth(anchor.year, anchor.month)),
      label: formatDateKey(from, { month: 'long', year: 'numeric' }),
    };
  }
  if (kind === 'year') {
    return { kind, from: `${anchor.year}-01-01`, to: `${anchor.year}-12-31`, label: String(anchor.year) };
  }
  const start = shiftMonth(monthOfKey(today), -11);
  return { kind, from: monthKey(start.year, start.month, 1), to: today, label: 'Últimos 12 meses' };
}

/** Meses cobertos pelo período, em ordem. */
export function monthsIn(period: Period): MonthRef[] {
  const months: MonthRef[] = [];
  const end = monthOfKey(period.to);
  for (let m = monthOfKey(period.from); m.year * 12 + m.month <= end.year * 12 + end.month; m = shiftMonth(m, 1)) months.push(m);
  return months;
}

const inRange = (log: WorkoutLog, from: string, to: string) => !log.deletedAt && log.date >= from && log.date <= to;
const lastDay = (period: Period, today: string) => (period.to < today ? period.to : today);

/** Treinos por dia no período (até hoje), para o mapa de calor. */
export function workoutsPerDay(logs: WorkoutLog[], period: Period, today: string): Map<string, number> {
  const end = lastDay(period, today);
  const perDay = new Map<string, number>();
  for (const log of logs) {
    if (inRange(log, period.from, end)) perDay.set(log.date, (perDay.get(log.date) ?? 0) + 1);
  }
  return perDay;
}

export interface FrequencyStats {
  activeDays: number;
  workouts: number;
  /** Dias do período já decorridos (até hoje). */
  elapsedDays: number;
  /** Treinos por semana, na média do período decorrido. */
  perWeek: number;
  /** Parte dos dias decorridos em que houve treino, de 0 a 100. */
  activeDayPercent: number;
  longestStreak: number;
  /** Dias seguidos até o fim do período (ou até hoje); um dia sem treino hoje não zera a sequência de ontem. */
  currentStreak: number;
  /** Treinos por dia da semana, de domingo (0) a sábado (6). */
  byWeekday: number[];
  byMode: Record<WorkoutMode, number>;
  byMonth: { month: MonthRef; workouts: number; days: number }[];
}

export function frequencyStats(logs: WorkoutLog[], period: Period, today: string): FrequencyStats {
  const end = lastDay(period, today);
  const perDay = workoutsPerDay(logs, period, today);
  const byWeekday = Array<number>(7).fill(0);
  const byMode: Record<WorkoutMode, number> = { strength: 0, free: 0, cardio: 0 };
  let workouts = 0;
  for (const log of logs) {
    if (!inRange(log, period.from, end)) continue;
    workouts++;
    byWeekday[weekdayOfKey(log.date)]++;
    byMode[log.mode]++;
  }

  const elapsedDays = end < period.from ? 0 : Math.round((keyToUtc(end) - keyToUtc(period.from)) / 86_400_000) + 1;

  let longestStreak = 0;
  let run = 0;
  for (let i = 0, day = period.from; i < elapsedDays; i++, day = addDaysKey(day, 1)) {
    run = perDay.has(day) ? run + 1 : 0;
    if (run > longestStreak) longestStreak = run;
  }

  let currentStreak = 0;
  if (elapsedDays > 0) {
    let day = perDay.has(end) ? end : addDaysKey(end, -1);
    while (day >= period.from && perDay.has(day)) {
      currentStreak++;
      day = addDaysKey(day, -1);
    }
  }

  const byMonth = monthsIn(period).map((month) => {
    const prefix = monthKey(month.year, month.month, 1).slice(0, 7);
    let monthWorkouts = 0;
    let days = 0;
    for (const [date, count] of perDay) {
      if (!date.startsWith(prefix)) continue;
      monthWorkouts += count;
      days++;
    }
    return { month, workouts: monthWorkouts, days };
  });

  return {
    activeDays: perDay.size,
    workouts,
    elapsedDays,
    perWeek: elapsedDays > 0 ? (workouts * 7) / elapsedDays : 0,
    activeDayPercent: elapsedDays > 0 ? Math.round((perDay.size / elapsedDays) * 100) : 0,
    longestStreak,
    currentStreak,
    byWeekday,
    byMode,
    byMonth,
  };
}

export interface CardioPoint {
  date: string;
  km: number;
  minutes: number;
  /** km/h */
  speed: number;
}

export interface CardioStats {
  sessions: number;
  /** Sessões sem distância informada: entram no tempo total, mas não na velocidade. */
  withoutDistance: number;
  totalKm: number;
  totalMinutes: number;
  /** Velocidade média do período em km/h: distância total dividida pelo tempo total. */
  avgSpeed: number | null;
  /** Ritmo médio em minutos por km. */
  pace: number | null;
  best: CardioPoint | null;
  slowest: CardioPoint | null;
  longest: CardioPoint | null;
  /** Uma velocidade por sessão, em ordem de data. */
  series: CardioPoint[];
  /** Desvio padrão das velocidades por sessão, em km/h. */
  spread: number | null;
  /** Variação da média da segunda metade das sessões sobre a primeira, em %. Exige ao menos 4 sessões. */
  trendPercent: number | null;
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export function cardioStats(logs: WorkoutLog[], activity: CardioActivity, period: Period, today: string): CardioStats {
  const end = lastDay(period, today);
  const sessions = logs
    .filter((l) => l.mode === 'cardio' && l.cardioActivity === activity && inRange(l, period.from, end))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  const series: CardioPoint[] = [];
  let totalMinutes = 0;
  for (const s of sessions) {
    totalMinutes += s.durationMinutes ?? 0;
    if (s.distanceKm && s.distanceKm > 0 && s.durationMinutes && s.durationMinutes > 0) {
      series.push({ date: s.date, km: s.distanceKm, minutes: s.durationMinutes, speed: s.distanceKm / (s.durationMinutes / 60) });
    }
  }

  const totalKm = series.reduce((sum, p) => sum + p.km, 0);
  const timedMinutes = series.reduce((sum, p) => sum + p.minutes, 0);
  const avgSpeed = timedMinutes > 0 ? totalKm / (timedMinutes / 60) : null;
  const speeds = series.map((p) => p.speed);
  const pick = (better: (a: CardioPoint, b: CardioPoint) => boolean) =>
    series.length ? series.reduce((a, b) => (better(b, a) ? b : a)) : null;

  let spread: number | null = null;
  let trendPercent: number | null = null;
  if (speeds.length >= 2) {
    const m = mean(speeds);
    spread = Math.sqrt(mean(speeds.map((v) => (v - m) ** 2)));
  }
  if (speeds.length >= 4) {
    const half = Math.floor(speeds.length / 2);
    const first = mean(speeds.slice(0, half));
    const second = mean(speeds.slice(speeds.length - half));
    trendPercent = ((second - first) / first) * 100;
  }

  return {
    sessions: sessions.length,
    withoutDistance: sessions.length - series.length,
    totalKm,
    totalMinutes,
    avgSpeed,
    pace: avgSpeed ? 60 / avgSpeed : null,
    best: pick((a, b) => a.speed > b.speed),
    slowest: pick((a, b) => a.speed < b.speed),
    longest: pick((a, b) => a.km > b.km),
    series,
    spread,
    trendPercent,
  };
}

/** 6.12 → "6:07" (minutos por km). */
export function formatPace(minutesPerKm: number): string {
  const totalSeconds = Math.round(minutesPerKm * 60);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}
