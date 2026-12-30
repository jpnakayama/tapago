import Dexie, { type Table } from 'dexie';
import type { FreeWorkoutTemplate, StrengthRoutine, WorkoutLog } from '../domain/schema';

/** `dirty = 1` marca registros alterados localmente que ainda não subiram para a nuvem. */
export type Stored<T> = T & { dirty: 0 | 1 };

export type TableName = 'routines' | 'templates' | 'logs';

export interface MetaRow {
  key: string;
  value: string;
}

export class GymDB extends Dexie {
  routines!: Table<Stored<StrengthRoutine>, string>;
  templates!: Table<Stored<FreeWorkoutTemplate>, string>;
  logs!: Table<Stored<WorkoutLog>, string>;
  meta!: Table<MetaRow, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      routines: 'id, updatedAt, dirty',
      templates: 'id, updatedAt, dirty',
      logs: 'id, date, updatedAt, dirty',
      meta: 'key',
    });
  }
}

export const LOCAL_USER = 'local';

/** Um banco por conta: trocar de usuário no mesmo aparelho nunca mistura dados. */
export const openDb = (userId: string = LOCAL_USER): GymDB => new GymDB(`treinos-${userId}`);

let current: GymDB | null = null;

export function setCurrentDb(db: GymDB | null): void {
  current = db;
}

export function getDb(): GymDB {
  if (!current) throw new Error('Banco local ainda não foi aberto');
  return current;
}
