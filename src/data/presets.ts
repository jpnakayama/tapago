import type { FreeWorkoutTemplate } from '../domain/schema';
import raw from './presets.json';

const SEED_TIMESTAMP = '2026-12-28T00:00:00.000Z';

/** Circuitos prontos sem equipamento. Ficam no código, não no banco. */
export const SYSTEM_PRESETS: FreeWorkoutTemplate[] = (
  raw as Omit<FreeWorkoutTemplate, 'createdAt' | 'updatedAt'>[]
).map((p) => ({ ...p, createdAt: SEED_TIMESTAMP, updatedAt: SEED_TIMESTAMP }));

export const getSystemPreset = (id: string): FreeWorkoutTemplate | undefined =>
  SYSTEM_PRESETS.find((p) => p.id === id);

/** Duração total em segundos de um template (todas as séries + descansos entre séries). */
export function templateTotalSeconds(t: Pick<FreeWorkoutTemplate, 'steps' | 'rounds' | 'restBetweenRoundsSeconds'>): number {
  const perRound = t.steps.reduce((sum, s) => sum + s.durationSeconds, 0);
  const between = (t.restBetweenRoundsSeconds ?? 0) * Math.max(0, t.rounds - 1);
  return perRound * t.rounds + between;
}
