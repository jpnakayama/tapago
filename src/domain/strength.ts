import { musclesFromExercises } from './muscles';
import type { MuscleGroup, StrengthRoutine, StrengthSetLog, WorkoutLog } from './schema';

/** Uma série durante a execução. Campos em texto porque vêm direto dos inputs. */
export interface SetDraft {
  reps: string;
  weight: string;
  completed: boolean;
}

/** Estado de um treino de musculação em andamento (salvo para retomar se o app fechar). */
export interface StrengthSession {
  routineId: string;
  startedAt: number;
  /** Séries por id de exercício. */
  sets: Record<string, SetDraft[]>;
  rest?: { endAt: number; totalSeconds: number; label: string };
}

/** "8-10" → "8", "12" → "12", "até a falha" → "". */
export function parseTargetReps(reps: string): string {
  return reps.match(/\d+/)?.[0] ?? '';
}

export function parseNumber(text: string): number | undefined {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

/** Última carga usada em cada exercício da ficha, olhando o treino mais recente primeiro. */
export function lastWeights(logs: WorkoutLog[], routineId: string): Map<string, number> {
  const result = new Map<string, number>();
  const history = logs
    .filter((l) => !l.deletedAt && l.strengthRoutineId === routineId && l.strengthSets?.length)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  for (const log of history) {
    // dentro do mesmo treino vale a carga da última série concluída
    const inThisLog = new Map<string, number>();
    for (const set of log.strengthSets!) {
      if (set.completed && set.weightKg !== undefined) inThisLog.set(set.exerciseId, set.weightKg);
    }
    for (const [exerciseId, weight] of inThisLog) {
      if (!result.has(exerciseId)) result.set(exerciseId, weight);
    }
  }
  return result;
}

const formatWeight = (kg: number | undefined): string => (kg === undefined ? '' : String(kg).replace('.', ','));

function blankSets(exercise: StrengthRoutine['exercises'][number], weight: number | undefined): SetDraft[] {
  return Array.from({ length: Math.max(1, exercise.sets) }, () => ({
    reps: parseTargetReps(exercise.reps),
    weight: formatWeight(weight),
    completed: false,
  }));
}

export function startSession(routine: StrengthRoutine, weights: Map<string, number>, now: number): StrengthSession {
  const sets: StrengthSession['sets'] = {};
  for (const e of routine.exercises) sets[e.id] = blankSets(e, weights.get(e.id) ?? e.targetWeightKg);
  return { routineId: routine.id, startedAt: now, sets };
}

/** Garante que a sessão salva cobre os exercícios atuais da ficha (caso ela tenha sido editada). */
export function reconcileSession(routine: StrengthRoutine, session: StrengthSession): StrengthSession {
  const sets: StrengthSession['sets'] = {};
  for (const e of routine.exercises) sets[e.id] = session.sets[e.id] ?? blankSets(e, e.targetWeightKg);
  return { ...session, sets };
}

export function sessionProgress(session: StrengthSession): { done: number; total: number } {
  const all = Object.values(session.sets).flat();
  return { done: all.filter((s) => s.completed).length, total: all.length };
}

export function sessionSetLogs(routine: StrengthRoutine, session: StrengthSession): StrengthSetLog[] {
  return routine.exercises.flatMap((e) =>
    (session.sets[e.id] ?? []).map((set, i) => ({
      exerciseId: e.id,
      exerciseName: e.name,
      setNumber: i + 1,
      repsDone: Math.round(parseNumber(set.reps) ?? 0),
      weightKg: parseNumber(set.weight),
      completed: set.completed,
    })),
  );
}

/** Grupos dos exercícios com ao menos uma série concluída; se nenhuma foi marcada, os da ficha toda. */
export function sessionMuscles(routine: StrengthRoutine, session: StrengthSession): MuscleGroup[] {
  const done = routine.exercises.filter((e) => session.sets[e.id]?.some((s) => s.completed));
  return musclesFromExercises(done.length ? done : routine.exercises);
}
