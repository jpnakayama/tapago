import { CARDIO_LABEL } from '../domain/logs';
import { musclesFromExercises } from '../domain/muscles';
import type { CardioActivity, Difficulty, MuscleGroup, StrengthExercise, StrengthRoutine, WorkoutLog } from '../domain/schema';
import { addDaysKey, dayOfYear, daysInYear, weekdayOfKey } from '../lib/date';
import type { GymDB } from './db';
import { SYSTEM_PRESETS, templateTotalSeconds } from './presets';

/** Gerador pseudoaleatório com semente: a demonstração sai igual toda vez. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ex = (id: string, name: string, primaryMuscle: MuscleGroup, secondaryMuscles: MuscleGroup[], sets: number, reps: string, kg?: number): StrengthExercise => ({
  id,
  name,
  primaryMuscle,
  secondaryMuscles,
  sets,
  reps,
  restSeconds: 60,
  targetWeightKg: kg,
});

function demoRoutines(stamp: string): StrengthRoutine[] {
  const base = { createdAt: stamp, updatedAt: stamp };
  return [
    {
      ...base,
      id: 'demo-a',
      code: 'A',
      title: 'Peito e tríceps',
      suggestedWeekdays: [1, 4],
      exercises: [
        ex('demo-a1', 'Supino reto', 'Peito', ['Tríceps', 'Ombros'], 4, '8-10', 50),
        ex('demo-a2', 'Supino inclinado com halteres', 'Peito', ['Ombros'], 3, '10', 18),
        ex('demo-a3', 'Crucifixo', 'Peito', [], 3, '12', 12),
        ex('demo-a4', 'Tríceps na polia', 'Tríceps', [], 3, '12', 25),
        ex('demo-a5', 'Tríceps testa', 'Tríceps', [], 3, '10', 20),
      ],
    },
    {
      ...base,
      id: 'demo-b',
      code: 'B',
      title: 'Costas e bíceps',
      suggestedWeekdays: [2, 5],
      exercises: [
        ex('demo-b1', 'Puxada frontal', 'Costas', ['Bíceps'], 4, '10', 45),
        ex('demo-b2', 'Remada curvada', 'Costas', ['Bíceps'], 3, '10', 40),
        ex('demo-b3', 'Remada baixa', 'Costas', [], 3, '12', 40),
        ex('demo-b4', 'Rosca direta', 'Bíceps', [], 3, '10', 24),
        ex('demo-b5', 'Rosca martelo', 'Bíceps', [], 3, '12', 12),
      ],
    },
    {
      ...base,
      id: 'demo-c',
      code: 'C',
      title: 'Pernas e ombros',
      suggestedWeekdays: [3, 6],
      exercises: [
        ex('demo-c1', 'Agachamento livre', 'Quadríceps', ['Glúteos', 'Posterior de Coxa'], 4, '8-10', 60),
        ex('demo-c2', 'Leg press', 'Quadríceps', ['Glúteos'], 3, '12', 140),
        ex('demo-c3', 'Mesa flexora', 'Posterior de Coxa', [], 3, '12', 35),
        ex('demo-c4', 'Panturrilha em pé', 'Panturrilha', [], 4, '15', 60),
        ex('demo-c5', 'Desenvolvimento com halteres', 'Ombros', ['Tríceps'], 3, '10', 16),
      ],
    },
  ];
}

/** Chance de treinar em cada dia da semana, de domingo a sábado. */
const WEEKDAY_CHANCE = [0.12, 0.82, 0.76, 0.72, 0.7, 0.62, 0.46];

/** Pausas que deixam o ano com cara de vida real: carnaval, uma gripe, férias e fim de ano. */
const BREAKS: [string, string][] = [
  ['02-14', '02-18'],
  ['04-20', '04-26'],
  ['07-11', '07-24'],
  ['12-24', '12-27'],
];

const round = (value: number, step: number) => Math.round(value / step) * step;

export interface DemoData {
  routines: StrengthRoutine[];
  logs: WorkoutLog[];
}

/**
 * Um ano fictício de treinos: cerca de quatro por semana, com musculação em rodízio A/B/C,
 * corrida e bike ficando mais rápidas ao longo dos meses e alguns circuitos de treino livre.
 */
export function generateDemoData(year: number): DemoData {
  const random = mulberry32(year * 7919);
  const stamp = `${year}-01-01T09:00:00.000Z`;
  const routines = demoRoutines(stamp);
  const circuits = SYSTEM_PRESETS.filter((p) => p.category !== 'mobility');
  const logs: WorkoutLog[] = [];
  let rotation = 0;
  let n = 0;

  const push = (date: string, log: Omit<WorkoutLog, 'id' | 'date' | 'createdAt' | 'updatedAt'>) => {
    const at = `${date}T${String(7 + Math.floor(random() * 13)).padStart(2, '0')}:30:00.000Z`;
    logs.push({ ...log, id: `demo-log-${++n}`, date, createdAt: at, updatedAt: at });
  };

  const cardio = (date: string, progress: number, activity: CardioActivity) => {
    const run = activity === 'run_walk';
    // a velocidade sobe ao longo do ano, com oscilação de um treino para o outro
    const speed = (run ? 8.4 + 2.1 * progress : 19.5 + 4.5 * progress) + (random() - 0.5) * (run ? 1.1 : 2.4);
    const km = run ? round(3.5 + random() * 5.5 + progress * 2, 0.1) : round(12 + random() * 16 + progress * 6, 0.5);
    const minutes = Math.max(15, Math.round((km / speed) * 60));
    push(date, {
      mode: 'cardio',
      title: CARDIO_LABEL[activity],
      durationMinutes: minutes,
      cardioActivity: activity,
      // uma parte dos treinos fica sem distância, como acontece de verdade
      distanceKm: random() < 0.08 ? undefined : Math.round(km * 10) / 10,
      difficulty: (2 + Math.floor(random() * 4)) as Difficulty,
      muscleGroups: ['Cardio / Full Body'],
    });
  };

  const total = daysInYear(year);
  for (let i = 0, date = `${year}-01-01`; i < total; i++, date = addDaysKey(date, 1)) {
    const monthDay = date.slice(5);
    if (BREAKS.some(([from, to]) => monthDay >= from && monthDay <= to)) continue;
    // janeiro começa animado, o inverno esfria um pouco, a primavera recupera
    const month = Number(date.slice(5, 7));
    const season = month === 1 ? 1.12 : month >= 6 && month <= 8 ? 0.86 : month >= 9 && month <= 11 ? 1.06 : 1;
    if (random() > WEEKDAY_CHANCE[weekdayOfKey(date)] * season) continue;

    const progress = (dayOfYear(date) - 1) / (total - 1);
    const pick = random();
    if (pick < 0.56) {
      const routine = routines[rotation++ % routines.length];
      push(date, {
        mode: 'strength',
        title: `Treino ${routine.code} — ${routine.title}`,
        durationMinutes: round(45 + random() * 30, 5),
        strengthRoutineId: routine.id,
        muscleGroups: musclesFromExercises(routine.exercises),
      });
      // de vez em quando, uma corrida leve depois da musculação
      if (random() < 0.07) cardio(date, progress, 'run_walk');
    } else if (pick < 0.86) {
      cardio(date, progress, random() < 0.68 ? 'run_walk' : 'bike');
    } else {
      const circuit = circuits[Math.floor(random() * circuits.length)];
      push(date, {
        mode: 'free',
        title: circuit.name,
        durationMinutes: Math.max(1, Math.round(templateTotalSeconds(circuit) / 60)),
        freeTemplateId: circuit.id,
        freeCompletedRounds: circuit.rounds,
        freeStepsSnapshot: circuit.steps,
        muscleGroups: circuit.defaultMuscleGroups,
      });
    }
  }

  return { routines, logs };
}

/** Recria o banco da demonstração do zero, para ela começar sempre igual. */
export async function seedDemo(db: GymDB, year: number): Promise<void> {
  const data = generateDemoData(year);
  await db.transaction('rw', db.routines, db.templates, db.logs, db.meta, async () => {
    await Promise.all([db.routines.clear(), db.templates.clear(), db.logs.clear(), db.meta.clear()]);
    await db.routines.bulkPut(data.routines.map((r) => ({ ...r, dirty: 0 as const })));
    await db.logs.bulkPut(data.logs.map((l) => ({ ...l, dirty: 0 as const })));
  });
}
