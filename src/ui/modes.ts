import type { WorkoutMode } from '../domain/schema';

export const MODES: WorkoutMode[] = ['strength', 'free', 'cardio'];

export const MODE_LABEL: Record<WorkoutMode, string> = {
  strength: 'Musculação',
  free: 'Treino livre',
  cardio: 'Cardio',
};

export const MODE_DOT: Record<WorkoutMode, string> = {
  strength: 'bg-strength',
  free: 'bg-free',
  cardio: 'bg-cardio',
};

export const MODE_BADGE: Record<WorkoutMode, string> = {
  strength: 'bg-strength/15 text-strength',
  free: 'bg-free/15 text-free',
  cardio: 'bg-cardio/15 text-cardio',
};
