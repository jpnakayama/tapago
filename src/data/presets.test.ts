import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS } from '../domain/schema';
import { SYSTEM_PRESETS, templateTotalSeconds } from './presets';

describe('presets do sistema', () => {
  it('cobrem as quatro categorias pedidas', () => {
    const categories = new Set(SYSTEM_PRESETS.map((p) => p.category));
    expect(categories).toEqual(new Set(['tabata', 'bodyweight_hiit', 'core', 'mobility']));
  });

  it('são válidos: sem equipamento, ids únicos, grupos musculares conhecidos', () => {
    const stepIds = new Set<string>();
    for (const preset of SYSTEM_PRESETS) {
      expect(preset.isSystemPreset).toBe(true);
      expect(preset.equipmentNeeded).toBe(false);
      expect(preset.rounds).toBeGreaterThan(0);
      expect(preset.defaultMuscleGroups.length).toBeGreaterThan(0);
      for (const group of preset.defaultMuscleGroups) expect(MUSCLE_GROUPS).toContain(group);
      for (const step of preset.steps) {
        expect(step.durationSeconds).toBeGreaterThan(0);
        expect(stepIds.has(step.id)).toBe(false);
        stepIds.add(step.id);
        for (const group of step.muscleGroups ?? []) expect(MUSCLE_GROUPS).toContain(group);
      }
    }
    expect(new Set(SYSTEM_PRESETS.map((p) => p.id)).size).toBe(SYSTEM_PRESETS.length);
  });

  it('calcula a duração total com descanso entre séries', () => {
    const tabata = SYSTEM_PRESETS.find((p) => p.id === 'preset-tabata-classico')!;
    expect(templateTotalSeconds(tabata)).toBe(240);
    expect(templateTotalSeconds({ rounds: 3, restBetweenRoundsSeconds: 30, steps: [
      { id: 'a', type: 'exercise', label: 'x', durationSeconds: 120 },
      { id: 'b', type: 'rest', label: 'y', durationSeconds: 10 },
    ] })).toBe(3 * 130 + 2 * 30);
  });
});
