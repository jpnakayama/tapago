// schema.ts — Modelo de dados para o app pessoal de planejamento e registro de exercícios

export type WorkoutMode = 'strength' | 'free' | 'cardio';

export type CardioActivity = 'run_walk' | 'bike';
export type Difficulty = 1 | 2 | 3 | 4 | 5;

export type MuscleGroup =
  | 'Peito'
  | 'Costas'
  | 'Ombros'
  | 'Bíceps'
  | 'Tríceps'
  | 'Quadríceps'
  | 'Posterior de Coxa'
  | 'Glúteos'
  | 'Panturrilha'
  | 'Core / Abdômen'
  | 'Cardio / Full Body';

export const MUSCLE_GROUPS: MuscleGroup[] = [
  'Peito',
  'Costas',
  'Ombros',
  'Bíceps',
  'Tríceps',
  'Quadríceps',
  'Posterior de Coxa',
  'Glúteos',
  'Panturrilha',
  'Core / Abdômen',
  'Cardio / Full Body',
];

export const MILESTONE_TARGETS = [50, 100, 150, 200, 250] as const;
export type MilestoneTarget = (typeof MILESTONE_TARGETS)[number];

export interface MilestoneProgress {
  target: MilestoneTarget;
  completedDays: number;
  achieved: boolean;
  achievedAt?: string; // ISO date YYYY-MM-DD
  remainingDays: number;
  estimatedDate?: string; // Calculado com base na média semanal
}

/* ============================================================================
 * 1. MODO MUSCULAÇÃO (Fichas A, B, C...)
 * ============================================================================ */

export interface StrengthExercise {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  sets: number;
  reps: string; // Ex: "8-10", "12", "até a falha"
  restSeconds: number;
  targetWeightKg?: number;
  notes?: string;
}

export interface StrengthRoutine {
  id: string;
  code: string; // Ex: "A", "B", "C"
  title: string; // Ex: "Treino A — Peito & Tríceps"
  suggestedWeekdays?: number[]; // 0 = Dom ... 6 = Sáb
  exercises: StrengthExercise[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string; // exclusão lógica (necessária para sincronizar)
}

/* ============================================================================
 * 2. MODO TREINO LIVRE (Timer Assimétrico + Tabata + Presets Peso Corporal)
 * ============================================================================ */

export type FreeStepType = 'exercise' | 'rest';

export interface FreeTimerStep {
  id: string;
  type: FreeStepType;
  label: string; // Ex: "Polichinelo", "Prancha", "Intervalo"
  durationSeconds: number; // Ex: 120, 30, 10
  muscleGroups?: MuscleGroup[]; // Opcional no bloco
  instructions?: string;
}

/**
 * 1 série (round) executa toda a lista de `steps` em ordem (exercícios + intervalos internos).
 * Exemplo do usuário:
 * steps: [
 *   { type: 'exercise', label: 'Exercício 1', durationSeconds: 120 },
 *   { type: 'rest', label: 'Intervalo', durationSeconds: 10 },
 *   { type: 'exercise', label: 'Exercício 2', durationSeconds: 30 },
 *   { type: 'rest', label: 'Intervalo', durationSeconds: 10 },
 * ]
 * rounds: 3
 */
export interface FreeWorkoutTemplate {
  id: string;
  name: string;
  description?: string;
  category: 'custom' | 'tabata' | 'bodyweight_hiit' | 'core' | 'mobility';
  equipmentNeeded: boolean;
  rounds: number;
  restBetweenRoundsSeconds?: number;
  steps: FreeTimerStep[];
  defaultMuscleGroups: MuscleGroup[]; // Pré-preenche o diário se vier de preset/cadastro
  isSystemPreset: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

/* ============================================================================
 * 3. REGISTRO DIÁRIO UNIFICADO (Calendário + Histórico + Metas)
 * ============================================================================ */

export interface StrengthSetLog {
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  repsDone: number;
  weightKg?: number;
  completed: boolean;
}

export interface WorkoutLog {
  id: string;
  date: string; // YYYY-MM-DD (chave para o calendário e contagem de dias únicos)
  mode: WorkoutMode;
  title: string; // Ex: "Treino A" ou "Circuito Core 12m"
  durationMinutes?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;

  // Referências opcionais
  strengthRoutineId?: string;
  freeTemplateId?: string;

  // Detalhes executados
  strengthSets?: StrengthSetLog[];
  freeCompletedRounds?: number;
  freeStepsSnapshot?: FreeTimerStep[];

  // Cardio: duração (durationMinutes) é obrigatória; distância e dificuldade são opcionais
  cardioActivity?: CardioActivity;
  distanceKm?: number;
  difficulty?: Difficulty;

  /**
   * Regra de negócio:
   * - Modo Musculação: preenchido automaticamente a partir dos exercícios executados.
   * - Modo Treino Livre: pré-preenchido se veio de `freeTemplateId`; caso contrário,
   *   obrigatório o usuário selecionar/incluir manualmente antes de salvar.
   */
  muscleGroups: MuscleGroup[];
  customMuscleLabels?: string[]; // Caso o usuário digite tags extras no treino livre
}

export interface CalendarDaySummary {
  date: string; // YYYY-MM-DD
  logs: WorkoutLog[];
  modes: WorkoutMode[];
  allMuscleGroups: string[];
  countsTowardAnnualGoal: boolean; // true se houver ao menos 1 log válido no dia
}

export interface AnnualGoalSummary {
  year: number;
  totalActiveDays: number;
  currentWeeklyAverage: number;
  milestones: MilestoneProgress[];
  nextMilestone?: MilestoneProgress;
}
