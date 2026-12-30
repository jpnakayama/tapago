import type { MuscleGroup, StrengthExercise } from './schema';
import { MUSCLE_GROUPS } from './schema';

/** Grupos trabalhados por uma lista de exercícios, na ordem padrão e sem repetição. */
export function musclesFromExercises(
  exercises: Pick<StrengthExercise, 'primaryMuscle' | 'secondaryMuscles'>[],
): MuscleGroup[] {
  const used = new Set<MuscleGroup>();
  for (const e of exercises) {
    used.add(e.primaryMuscle);
    e.secondaryMuscles.forEach((m) => used.add(m));
  }
  return MUSCLE_GROUPS.filter((m) => used.has(m));
}
