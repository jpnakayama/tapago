import type { FreeWorkoutTemplate } from '../../domain/schema';

export const CATEGORY_LABEL: Record<FreeWorkoutTemplate['category'], string> = {
  custom: 'Meu circuito',
  tabata: 'Tabata',
  bodyweight_hiit: 'HIIT',
  core: 'Core',
  mobility: 'Mobilidade',
};

/** 90 → "1:30" */
export const clock = (totalSeconds: number): string =>
  `${Math.floor(totalSeconds / 60)}:${String(Math.floor(totalSeconds % 60)).padStart(2, '0')}`;

/** 690 → "11 min 30s", 45 → "45s" */
export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m} min` : `${m} min ${s}s`;
}
