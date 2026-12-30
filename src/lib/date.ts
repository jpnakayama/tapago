/** Data local no formato YYYY-MM-DD (chave do calendário). */
export function toDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const nowIso = (): string => new Date().toISOString();

export const newId = (): string => crypto.randomUUID();

const DAY_MS = 86_400_000;

/** Contas de calendário são feitas em UTC para não sofrer com fuso/horário de verão. */
export function keyToUtc(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export const utcToKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDaysKey = (key: string, days: number): string => utcToKey(keyToUtc(key) + days * DAY_MS);

export const yearOfKey = (key: string): number => Number(key.slice(0, 4));

export const dayOfYear = (key: string): number =>
  Math.round((keyToUtc(key) - Date.UTC(yearOfKey(key), 0, 1)) / DAY_MS) + 1;

export const daysInYear = (year: number): number =>
  Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY_MS);

/** `month` de 0 a 11. */
export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

export const weekdayOfKey = (key: string): number => new Date(keyToUtc(key)).getUTCDay();

export const monthKey = (year: number, month: number, day: number): string =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export function formatDateKey(key: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' }).format(keyToUtc(key));
}
