import { completedRounds, type Segment, type TimerState } from './freeTimer';
import { musclesFromExercises } from './muscles';
import {
  MUSCLE_GROUPS,
  type CardioActivity,
  type Difficulty,
  type FreeWorkoutTemplate,
  type MuscleGroup,
  type StrengthRoutine,
  type WorkoutLog,
} from './schema';
import { sessionSetLogs, type StrengthSession } from './strength';

export const MUSCLES_REQUIRED_MESSAGE = 'Selecione ou adicione ao menos um grupo muscular antes de salvar.';

export interface MuscleSelection {
  muscleGroups: MuscleGroup[];
  customMuscleLabels?: string[];
}

/**
 * Arruma a seleção antes de salvar: grupos na ordem padrão e sem repetição; rótulos livres
 * sem espaços sobrando nem duplicados, e os que coincidem com um grupo padrão viram o grupo.
 */
export function normalizeMuscles(groups: MuscleGroup[], custom: string[] = []): MuscleSelection {
  const selected = new Set<MuscleGroup>(groups);
  const labels: string[] = [];
  for (const raw of custom) {
    const label = raw.trim();
    if (!label) continue;
    const standard = MUSCLE_GROUPS.find((g) => g.toLowerCase() === label.toLowerCase());
    if (standard) selected.add(standard);
    else if (!labels.some((l) => l.toLowerCase() === label.toLowerCase())) labels.push(label);
  }
  return {
    muscleGroups: MUSCLE_GROUPS.filter((g) => selected.has(g)),
    customMuscleLabels: labels.length ? labels : undefined,
  };
}

/**
 * Regra de fechamento: todo registro precisa de ao menos um grupo muscular (padrão ou digitado).
 * Devolve a mensagem de erro, ou null se pode salvar.
 */
export function validateMuscles(selection: MuscleSelection): string | null {
  const count = selection.muscleGroups.length + (selection.customMuscleLabels?.length ?? 0);
  return count === 0 ? MUSCLES_REQUIRED_MESSAGE : null;
}

/** Grupos que já vêm preenchidos no fechamento de um treino livre (vazio se o circuito não tem). */
export function freeLogDefaults(template: Pick<FreeWorkoutTemplate, 'defaultMuscleGroups'> | undefined): MuscleGroup[] {
  return template ? MUSCLE_GROUPS.filter((g) => template.defaultMuscleGroups.includes(g)) : [];
}

type NewLog = Omit<WorkoutLog, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

interface CommonInput {
  date: string;
  durationMinutes?: number;
  notes?: string;
  groups: MuscleGroup[];
  custom?: string[];
}

const minutes = (value: number | undefined) => (value && value > 0 ? Math.round(value) : undefined);

export function buildStrengthLog(routine: StrengthRoutine, session: StrengthSession, input: CommonInput): NewLog {
  return {
    date: input.date,
    mode: 'strength',
    title: `Treino ${routine.code} — ${routine.title}`,
    durationMinutes: minutes(input.durationMinutes),
    notes: input.notes?.trim() || undefined,
    strengthRoutineId: routine.id,
    strengthSets: sessionSetLogs(routine, session),
    ...normalizeMuscles(input.groups, input.custom),
  };
}

export function buildFreeLog(
  template: FreeWorkoutTemplate,
  timeline: Segment[],
  timer: TimerState,
  input: CommonInput,
): NewLog {
  return {
    date: input.date,
    mode: 'free',
    title: template.name,
    durationMinutes: minutes(input.durationMinutes),
    notes: input.notes?.trim() || undefined,
    freeTemplateId: template.id,
    freeCompletedRounds: completedRounds(timeline, timer, template.rounds),
    freeStepsSnapshot: template.steps,
    ...normalizeMuscles(input.groups, input.custom),
  };
}

/** Registro simples de uma ficha feita, sem o detalhe série a série. */
export function buildQuickStrengthLog(routine: StrengthRoutine, input: CommonInput): NewLog {
  return {
    date: input.date,
    mode: 'strength',
    title: `Treino ${routine.code} — ${routine.title}`,
    durationMinutes: minutes(input.durationMinutes),
    notes: input.notes?.trim() || undefined,
    strengthRoutineId: routine.id,
    ...normalizeMuscles(input.groups, input.custom),
  };
}

/** Grupos que já vêm marcados ao registrar uma ficha. */
export const routineMuscles = (routine: StrengthRoutine): MuscleGroup[] => musclesFromExercises(routine.exercises);

export const CARDIO_LABEL: Record<CardioActivity, string> = {
  run_walk: 'Corrida / Caminhada',
  bike: 'Bike',
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  1: 'Muito leve',
  2: 'Leve',
  3: 'Moderado',
  4: 'Difícil',
  5: 'Máximo',
};

export interface CardioInput {
  date: string;
  activity: CardioActivity;
  durationMinutes: number | undefined;
  distanceKm?: number;
  difficulty?: Difficulty;
  notes?: string;
}

/** No cardio o tempo é obrigatório. Devolve a mensagem de erro, ou null se pode salvar. */
export function validateCardio(input: CardioInput): string | null {
  return input.durationMinutes && input.durationMinutes > 0 ? null : 'Informe o tempo do treino em minutos.';
}

export function buildCardioLog(input: CardioInput): NewLog {
  return {
    date: input.date,
    mode: 'cardio',
    title: CARDIO_LABEL[input.activity],
    durationMinutes: minutes(input.durationMinutes),
    notes: input.notes?.trim() || undefined,
    cardioActivity: input.activity,
    distanceKm: input.distanceKm && input.distanceKm > 0 ? input.distanceKm : undefined,
    difficulty: input.difficulty,
    muscleGroups: ['Cardio / Full Body'],
  };
}
