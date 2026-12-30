import { describe, expect, it } from 'vitest';
import type { StrengthRoutine, WorkoutLog } from './schema';
import {
  lastWeights,
  parseNumber,
  parseTargetReps,
  reconcileSession,
  sessionMuscles,
  sessionProgress,
  sessionSetLogs,
  startSession,
} from './strength';

const routine: StrengthRoutine = {
  id: 'r1',
  code: 'A',
  title: 'Peito & Tríceps',
  createdAt: '',
  updatedAt: '',
  exercises: [
    { id: 'e1', name: 'Supino', primaryMuscle: 'Peito', secondaryMuscles: ['Tríceps', 'Ombros'], sets: 3, reps: '8-10', restSeconds: 90, targetWeightKg: 40 },
    { id: 'e2', name: 'Tríceps corda', primaryMuscle: 'Tríceps', secondaryMuscles: [], sets: 2, reps: 'até a falha', restSeconds: 60 },
    { id: 'e3', name: 'Prancha', primaryMuscle: 'Core / Abdômen', secondaryMuscles: [], sets: 1, reps: '1', restSeconds: 30 },
  ],
};

const pastLog = (date: string, sets: WorkoutLog['strengthSets'], over: Partial<WorkoutLog> = {}): WorkoutLog => ({
  id: date,
  date,
  mode: 'strength',
  title: 'A',
  createdAt: `${date}T10:00:00.000Z`,
  updatedAt: `${date}T10:00:00.000Z`,
  muscleGroups: ['Peito'],
  strengthRoutineId: 'r1',
  strengthSets: sets,
  ...over,
});

describe('entradas', () => {
  it('extrai a repetição alvo', () => {
    expect(parseTargetReps('8-10')).toBe('8');
    expect(parseTargetReps('12')).toBe('12');
    expect(parseTargetReps('até a falha')).toBe('');
  });

  it('lê números com vírgula e rejeita lixo', () => {
    expect(parseNumber('42,5')).toBe(42.5);
    expect(parseNumber(' 40 ')).toBe(40);
    expect(parseNumber('')).toBeUndefined();
    expect(parseNumber('abc')).toBeUndefined();
    expect(parseNumber('-5')).toBeUndefined();
  });
});

describe('sessão de musculação', () => {
  it('começa com as séries da ficha, repetição alvo e carga alvo', () => {
    const session = startSession(routine, new Map(), 1000);
    expect(session.sets.e1).toHaveLength(3);
    expect(session.sets.e1[0]).toEqual({ reps: '8', weight: '40', completed: false });
    expect(session.sets.e2[0]).toEqual({ reps: '', weight: '', completed: false });
    expect(sessionProgress(session)).toEqual({ done: 0, total: 6 });
  });

  it('prefere a carga do último treino à carga alvo', () => {
    const weights = lastWeights(
      [
        pastLog('2027-01-04', [{ exerciseId: 'e1', exerciseName: 'Supino', setNumber: 1, repsDone: 8, weightKg: 42.5, completed: true }]),
        pastLog('2027-01-11', [
          { exerciseId: 'e1', exerciseName: 'Supino', setNumber: 1, repsDone: 8, weightKg: 45, completed: true },
          { exerciseId: 'e1', exerciseName: 'Supino', setNumber: 2, repsDone: 6, weightKg: 47.5, completed: true },
          { exerciseId: 'e1', exerciseName: 'Supino', setNumber: 3, repsDone: 0, weightKg: 50, completed: false },
        ]),
        pastLog('2027-01-12', [{ exerciseId: 'e1', exerciseName: 'Supino', setNumber: 1, repsDone: 8, weightKg: 99, completed: true }], { strengthRoutineId: 'outra' }),
        pastLog('2027-01-13', [{ exerciseId: 'e1', exerciseName: 'Supino', setNumber: 1, repsDone: 8, weightKg: 98, completed: true }], { deletedAt: 'x' }),
      ],
      'r1',
    );
    expect(weights.get('e1')).toBe(47.5);
    expect(weights.has('e2')).toBe(false);
    expect(startSession(routine, weights, 0).sets.e1[0].weight).toBe('47,5');
  });

  it('gera o log das séries e os grupos musculares dos exercícios feitos', () => {
    const session = startSession(routine, new Map(), 0);
    session.sets.e1[0] = { reps: '10', weight: '42,5', completed: true };
    session.sets.e1[1] = { reps: '8', weight: '42,5', completed: true };
    session.sets.e3[0].completed = true;

    expect(sessionProgress(session)).toEqual({ done: 3, total: 6 });
    // Supino (Peito, Tríceps, Ombros) + Prancha (Core); Tríceps corda não foi feito mas Tríceps entra pelo supino
    expect(sessionMuscles(routine, session)).toEqual(['Peito', 'Ombros', 'Tríceps', 'Core / Abdômen']);

    const logs = sessionSetLogs(routine, session);
    expect(logs).toHaveLength(6);
    expect(logs[0]).toEqual({ exerciseId: 'e1', exerciseName: 'Supino', setNumber: 1, repsDone: 10, weightKg: 42.5, completed: true });
    expect(logs[3]).toEqual({ exerciseId: 'e2', exerciseName: 'Tríceps corda', setNumber: 1, repsDone: 0, weightKg: undefined, completed: false });
  });

  it('sem nenhuma série marcada, sugere os grupos da ficha inteira', () => {
    expect(sessionMuscles(routine, startSession(routine, new Map(), 0))).toEqual(['Peito', 'Ombros', 'Tríceps', 'Core / Abdômen']);
  });

  it('retomar depois de editar a ficha mantém o que já foi feito', () => {
    const session = startSession(routine, new Map(), 0);
    session.sets.e1[0].completed = true;
    const edited: StrengthRoutine = {
      ...routine,
      exercises: [routine.exercises[0], { id: 'e9', name: 'Crucifixo', primaryMuscle: 'Peito', secondaryMuscles: [], sets: 2, reps: '12', restSeconds: 60 }],
    };
    const resumed = reconcileSession(edited, session);
    expect(Object.keys(resumed.sets)).toEqual(['e1', 'e9']);
    expect(resumed.sets.e1[0].completed).toBe(true);
    expect(resumed.sets.e9).toHaveLength(2);
  });
});
