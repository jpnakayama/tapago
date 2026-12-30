import { describe, expect, it } from 'vitest';
import { GymDB } from '../data/db';
import { SYSTEM_PRESETS } from '../data/presets';
import { createRepositories } from '../data/repository';
import { buildTimeline, skip, start, tick } from './freeTimer';
import { computeAnnualGoal, summarizeDays } from './goals';
import {
  MUSCLES_REQUIRED_MESSAGE,
  buildCardioLog,
  buildFreeLog,
  buildQuickStrengthLog,
  buildStrengthLog,
  freeLogDefaults,
  normalizeMuscles,
  routineMuscles,
  validateCardio,
  validateMuscles,
} from './logs';
import type { FreeWorkoutTemplate, StrengthRoutine } from './schema';
import { sessionMuscles, startSession } from './strength';

const core = SYSTEM_PRESETS.find((p) => p.id === 'preset-core-10m')!;
const noGroups: FreeWorkoutTemplate = {
  id: 'meu',
  name: 'Corrida 20/10',
  category: 'custom',
  equipmentNeeded: false,
  rounds: 2,
  steps: [
    { id: 'a', type: 'exercise', label: 'Corrida', durationSeconds: 20 },
    { id: 'b', type: 'rest', label: 'Intervalo', durationSeconds: 10 },
  ],
  defaultMuscleGroups: [],
  isSystemPreset: false,
  createdAt: '',
  updatedAt: '',
};
const routine: StrengthRoutine = {
  id: 'r1',
  code: 'B',
  title: 'Pernas',
  createdAt: '',
  updatedAt: '',
  exercises: [
    { id: 'e1', name: 'Agachamento', primaryMuscle: 'Quadríceps', secondaryMuscles: ['Glúteos'], sets: 2, reps: '10', restSeconds: 60 },
    { id: 'e2', name: 'Panturrilha em pé', primaryMuscle: 'Panturrilha', secondaryMuscles: [], sets: 2, reps: '15', restSeconds: 45 },
  ],
};
const T0 = 5_000_000;

describe('regra dos grupos musculares', () => {
  it('bloqueia o salvamento sem nenhum grupo', () => {
    expect(validateMuscles(normalizeMuscles([], []))).toBe(MUSCLES_REQUIRED_MESSAGE);
    expect(validateMuscles(normalizeMuscles([], ['   ']))).toBe(MUSCLES_REQUIRED_MESSAGE);
  });

  it('aceita um grupo padrão ou um rótulo digitado', () => {
    expect(validateMuscles(normalizeMuscles(['Peito'], []))).toBeNull();
    expect(validateMuscles(normalizeMuscles([], ['Antebraço']))).toBeNull();
  });

  it('normaliza: ordem padrão, sem duplicados, e rótulo igual a grupo padrão vira o grupo', () => {
    expect(normalizeMuscles(['Tríceps', 'Peito', 'Peito'], [' Antebraço ', 'antebraço', 'costas', ''])).toEqual({
      muscleGroups: ['Peito', 'Costas', 'Tríceps'],
      customMuscleLabels: ['Antebraço'],
    });
    expect(normalizeMuscles(['Peito'], []).customMuscleLabels).toBeUndefined();
  });
});

describe('fechamento do treino livre', () => {
  it('vindo de um circuito com grupos, já chega preenchido e pode salvar', () => {
    const groups = freeLogDefaults(core);
    expect(groups).toEqual(['Core / Abdômen']);
    expect(validateMuscles(normalizeMuscles(groups))).toBeNull();
  });

  it('sem cadastro prévio (ou circuito sem grupos) chega vazio e exige escolha manual', () => {
    expect(freeLogDefaults(undefined)).toEqual([]);
    const groups = freeLogDefaults(noGroups);
    expect(validateMuscles(normalizeMuscles(groups))).toBe(MUSCLES_REQUIRED_MESSAGE);
    expect(validateMuscles(normalizeMuscles(groups, ['Corrida']))).toBeNull();
    expect(validateMuscles(normalizeMuscles(['Cardio / Full Body']))).toBeNull();
  });

  it('treino completo gera o log com circuito, séries completas e blocos executados', () => {
    const timeline = buildTimeline(core);
    const timer = tick(timeline, start(timeline, T0), T0 + 3_600_000);
    const log = buildFreeLog(core, timeline, timer, { date: '2027-02-01', durationMinutes: 11.4, groups: freeLogDefaults(core), notes: '  ' });
    expect(log).toMatchObject({
      date: '2027-02-01',
      mode: 'free',
      title: 'Core de Aço (10 min)',
      durationMinutes: 11,
      freeTemplateId: 'preset-core-10m',
      freeCompletedRounds: 3,
      muscleGroups: ['Core / Abdômen'],
    });
    expect(log.notes).toBeUndefined();
    expect(log.freeStepsSnapshot).toEqual(core.steps);
  });

  it('encerrar no meio registra só as séries completas', () => {
    const timeline = buildTimeline(noGroups, 0);
    // pula os dois blocos da série 1 e para no começo da série 2
    let timer = start(timeline, T0);
    timer = skip(timeline, timer, T0 + 1000);
    timer = skip(timeline, timer, T0 + 2000);
    const log = buildFreeLog(noGroups, timeline, timer, { date: '2027-02-01', groups: [], custom: ['Corrida'] });
    expect(log.freeCompletedRounds).toBe(1);
    expect(log.muscleGroups).toEqual([]);
    expect(log.customMuscleLabels).toEqual(['Corrida']);
    expect(log.durationMinutes).toBeUndefined();
  });
});

describe('fechamento da musculação', () => {
  it('grupos vêm dos exercícios feitos e o usuário pode ajustar antes de salvar', () => {
    const session = startSession(routine, new Map(), T0);
    session.sets.e1[0].completed = true;
    const auto = sessionMuscles(routine, session);
    expect(auto).toEqual(['Quadríceps', 'Glúteos']);

    const adjusted = [...auto, 'Posterior de Coxa' as const];
    const log = buildStrengthLog(routine, session, { date: '2027-02-02', durationMinutes: 48, groups: adjusted });
    expect(log).toMatchObject({
      mode: 'strength',
      title: 'Treino B — Pernas',
      strengthRoutineId: 'r1',
      durationMinutes: 48,
      muscleGroups: ['Quadríceps', 'Posterior de Coxa', 'Glúteos'],
    });
    expect(log.strengthSets).toHaveLength(4);
    expect(log.strengthSets!.filter((s) => s.completed)).toHaveLength(1);
  });
});

describe('do fechamento até o calendário e as metas', () => {
  it('treinos salvos aparecem no dia certo e contam um dia único cada', async () => {
    const db = new GymDB(`fluxo-${Math.random()}`);
    const repos = createRepositories(() => db);

    const timeline = buildTimeline(core);
    const done = tick(timeline, start(timeline, T0), T0 + 3_600_000);
    await repos.logs.save(buildFreeLog(core, timeline, done, { date: '2027-01-04', groups: freeLogDefaults(core) }));

    const session = startSession(routine, new Map(), T0);
    session.sets.e2[0].completed = true;
    // mesmo dia do treino livre: dois treinos, um dia
    await repos.logs.save(buildStrengthLog(routine, session, { date: '2027-01-04', groups: sessionMuscles(routine, session) }));
    // registro retroativo em outra data
    await repos.logs.save(buildStrengthLog(routine, session, { date: '2027-01-02', groups: sessionMuscles(routine, session) }));

    const logs = await repos.logs.listByYear(2027);
    const day = summarizeDays(logs).get('2027-01-04')!;
    expect(day.logs).toHaveLength(2);
    expect(day.modes).toEqual(['strength', 'free']);
    expect(day.allMuscleGroups.sort()).toEqual(['Core / Abdômen', 'Panturrilha']);

    const goal = computeAnnualGoal(logs, 2027, '2027-01-07');
    expect(goal.totalActiveDays).toBe(2);
    expect(goal.currentWeeklyAverage).toBeCloseTo(2);
    expect(goal.nextMilestone).toMatchObject({ target: 50, remainingDays: 48 });
  });
});

describe('registro simples de musculação', () => {
  it('registra a ficha escolhida com os grupos dela, sem séries', () => {
    const log = buildQuickStrengthLog(routine, { date: '2027-01-05', groups: routineMuscles(routine) });
    expect(log).toMatchObject({
      mode: 'strength',
      title: 'Treino B — Pernas',
      strengthRoutineId: 'r1',
      muscleGroups: ['Quadríceps', 'Glúteos', 'Panturrilha'],
    });
    expect(log.strengthSets).toBeUndefined();
    expect(log.durationMinutes).toBeUndefined();
    expect(validateMuscles(log)).toBeNull();
  });
});

describe('cardio', () => {
  it('exige o tempo', () => {
    expect(validateCardio({ date: '2027-01-05', activity: 'bike', durationMinutes: undefined })).toBeTruthy();
    expect(validateCardio({ date: '2027-01-05', activity: 'bike', durationMinutes: 0 })).toBeTruthy();
    expect(validateCardio({ date: '2027-01-05', activity: 'bike', durationMinutes: 30 })).toBeNull();
  });

  it('distância e dificuldade são opcionais', () => {
    expect(buildCardioLog({ date: '2027-01-05', activity: 'run_walk', durationMinutes: 42 })).toEqual({
      date: '2027-01-05',
      mode: 'cardio',
      title: 'Corrida / Caminhada',
      durationMinutes: 42,
      notes: undefined,
      cardioActivity: 'run_walk',
      distanceKm: undefined,
      difficulty: undefined,
      muscleGroups: ['Cardio / Full Body'],
    });
  });

  it('guarda distância e dificuldade quando informadas e conta para as metas', () => {
    const log = buildCardioLog({ date: '2027-01-05', activity: 'bike', durationMinutes: 50, distanceKm: 18.5, difficulty: 4 });
    expect(log).toMatchObject({ title: 'Bike', cardioActivity: 'bike', distanceKm: 18.5, difficulty: 4 });
    const full = { ...log, id: 'c1', createdAt: 'x', updatedAt: 'x' };
    expect(summarizeDays([full]).get('2027-01-05')!.modes).toEqual(['cardio']);
    expect(computeAnnualGoal([full], 2027, '2027-01-06').totalActiveDays).toBe(1);
  });
});
