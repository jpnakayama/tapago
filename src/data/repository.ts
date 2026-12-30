import type { Table } from 'dexie';
import type { FreeWorkoutTemplate, StrengthRoutine, WorkoutLog } from '../domain/schema';
import { newId, nowIso } from '../lib/date';
import { getDb, type GymDB, type Stored, type TableName } from './db';
import { SYSTEM_PRESETS, getSystemPreset } from './presets';

interface Entity {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

/** Dados para criar/atualizar: id e datas são preenchidos pelo repositório. */
export type Draft<T extends Entity> = Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> & {
  id?: string;
  createdAt?: string;
};

let changeListener: (() => void) | null = null;

/** O gerenciador de sync se inscreve aqui para subir alterações logo após cada gravação. */
export function setChangeListener(fn: (() => void) | null): void {
  changeListener = fn;
}

function strip<T>(row: Stored<T>): T {
  const { dirty: _dirty, ...rest } = row;
  return rest as unknown as T;
}

export function createRepo<T extends Entity>(name: TableName, db: () => GymDB = getDb) {
  const table = () => db().table(name) as Table<Stored<T>, string>;

  return {
    /** Registros ativos (sem os excluídos). */
    async list(): Promise<T[]> {
      const rows = await table().toArray();
      return rows.filter((r) => !r.deletedAt).map(strip);
    },

    async get(id: string): Promise<T | undefined> {
      const row = await table().get(id);
      return row && !row.deletedAt ? strip(row) : undefined;
    },

    async save(draft: Draft<T>): Promise<T> {
      const now = nowIso();
      const id = draft.id ?? newId();
      const existing = await table().get(id);
      const entity = {
        ...draft,
        id,
        createdAt: draft.createdAt ?? existing?.createdAt ?? now,
        updatedAt: now,
      } as unknown as T;
      await table().put({ ...entity, dirty: 1 });
      changeListener?.();
      return entity;
    },

    /** Exclusão lógica: o registro some das listas e a exclusão é sincronizada. */
    async remove(id: string): Promise<void> {
      const row = await table().get(id);
      if (!row || row.deletedAt) return;
      const now = nowIso();
      await table().put({ ...row, deletedAt: now, updatedAt: now, dirty: 1 });
      changeListener?.();
    },
  };
}

export function createRepositories(db: () => GymDB = getDb) {
  const routines = createRepo<StrengthRoutine>('routines', db);
  const customTemplates = createRepo<FreeWorkoutTemplate>('templates', db);
  const logs = createRepo<WorkoutLog>('logs', db);

  return {
    routines,

    templates: {
      ...customTemplates,
      /** Presets do sistema primeiro, depois os treinos criados pelo usuário. */
      async list(): Promise<FreeWorkoutTemplate[]> {
        return [...SYSTEM_PRESETS, ...(await customTemplates.list())];
      },
      async get(id: string): Promise<FreeWorkoutTemplate | undefined> {
        return getSystemPreset(id) ?? customTemplates.get(id);
      },
      /** Editar um preset do sistema gera uma cópia `custom`; o original fica intacto. */
      async save(draft: Draft<FreeWorkoutTemplate>): Promise<FreeWorkoutTemplate> {
        if (draft.id && getSystemPreset(draft.id)) {
          return customTemplates.save({
            ...draft,
            id: undefined,
            createdAt: undefined,
            category: 'custom',
            isSystemPreset: false,
            steps: draft.steps.map((s) => ({ ...s, id: newId() })),
          });
        }
        return customTemplates.save({ ...draft, isSystemPreset: false });
      },
      async remove(id: string): Promise<void> {
        if (getSystemPreset(id)) return;
        return customTemplates.remove(id);
      },
    },

    logs: {
      ...logs,
      /** Logs ativos entre duas datas YYYY-MM-DD (inclusive). */
      async listByDateRange(from: string, to: string): Promise<WorkoutLog[]> {
        const rows = await db().logs.where('date').between(from, to, true, true).toArray();
        return rows.filter((r) => !r.deletedAt).map(strip);
      },
      listByYear(year: number): Promise<WorkoutLog[]> {
        return this.listByDateRange(`${year}-01-01`, `${year}-12-31`);
      },
    },
  };
}

export const repos = createRepositories();
