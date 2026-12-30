import type { StrengthSession } from '../domain/strength';
import { getDb } from './db';

const KEY = 'session:strength';

/** Treino em andamento. Fica só neste aparelho (a tabela `meta` não é sincronizada). */
export async function loadStrengthSession(): Promise<StrengthSession | null> {
  const row = await getDb().meta.get(KEY);
  if (!row) return null;
  try {
    return JSON.parse(row.value) as StrengthSession;
  } catch {
    return null;
  }
}

export async function saveStrengthSession(session: StrengthSession): Promise<void> {
  await getDb().meta.put({ key: KEY, value: JSON.stringify(session) });
}

export async function clearStrengthSession(): Promise<void> {
  await getDb().meta.delete(KEY);
}
