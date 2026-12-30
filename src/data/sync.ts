import type { GymDB, TableName } from './db';

export interface RemoteRow {
  id: string;
  /** A entidade completa, como está no banco local (sem `dirty`). */
  data: { id: string; updatedAt: string; deletedAt?: string };
  server_updated_at: string;
}

export interface PushRow {
  id: string;
  data: RemoteRow['data'];
  updated_at: string;
  deleted_at: string | null;
}

/** Contrato da nuvem. Supabase é uma implementação; os testes usam outra em memória. */
export interface RemoteStore {
  /** Linhas com `server_updated_at >= since` (todas se `since` for null), em ordem crescente. */
  pull(table: string, since: string | null): Promise<RemoteRow[]>;
  push(table: string, rows: PushRow[]): Promise<void>;
}

/**
 * `shared`: a tabela é lida por todas as contas (fichas compartilhadas). Ela é sempre baixada
 * inteira, sem cursor, para que linhas antigas de outras contas apareçam; é uma tabela pequena.
 */
export const SYNC_TABLES: { local: TableName; remote: string; shared?: boolean }[] = [
  { local: 'routines', remote: 'strength_routines', shared: true },
  { local: 'templates', remote: 'free_templates' },
  { local: 'logs', remote: 'workout_logs' },
];

export interface SyncResult {
  pulled: number;
  pushed: number;
}

/**
 * Uma rodada de sincronização: baixa o que mudou na nuvem, depois sobe o que mudou aqui.
 * Conflito no mesmo registro: vence o `updatedAt` mais recente.
 */
export async function syncOnce(db: GymDB, remote: RemoteStore): Promise<SyncResult> {
  const result: SyncResult = { pulled: 0, pushed: 0 };

  for (const { local, remote: remoteName, shared } of SYNC_TABLES) {
    const table = db.table(local);
    const cursorKey = `pull:${remoteName}`;
    const cursor = shared ? null : ((await db.meta.get(cursorKey))?.value ?? null);

    const rows = await remote.pull(remoteName, cursor);
    for (const row of rows) {
      const applied = await db.transaction('rw', table, async () => {
        const mine = await table.get(row.id);
        if (mine && mine.updatedAt >= row.data.updatedAt) return false;
        await table.put({ ...row.data, dirty: 0 });
        return true;
      });
      if (applied) result.pulled++;
    }
    const last = rows.at(-1);
    if (last && !shared) await db.meta.put({ key: cursorKey, value: last.server_updated_at });

    const dirty = await table.where('dirty').equals(1).toArray();
    if (dirty.length === 0) continue;

    await remote.push(
      remoteName,
      dirty.map(({ dirty: _dirty, ...data }) => ({
        id: data.id,
        data,
        updated_at: data.updatedAt,
        deleted_at: data.deletedAt ?? null,
      })),
    );
    // Só limpa a marca se o registro não foi alterado de novo durante o envio.
    for (const sent of dirty) {
      await table
        .where('id')
        .equals(sent.id)
        .modify((r) => {
          if (r.updatedAt === sent.updatedAt) r.dirty = 0;
        });
    }
    result.pushed += dirty.length;
  }

  return result;
}
