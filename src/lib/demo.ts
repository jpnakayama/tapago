import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Modo demonstração: abre o app como se fosse de alguém que treinou o ano de 2026 inteiro.
 * Usa um banco local próprio, com dados fictícios, e nunca sincroniza. Os dados reais não são tocados.
 */
const KEY = 'treinos:demo';
const listeners = new Set<() => void>();

/** No modo demonstração o app se comporta como se hoje fosse o último dia de 2026. */
export const DEMO_TODAY = '2026-12-31';
export const DEMO_YEAR = 2026;
export const DEMO_USER = 'demo';

/** SHA-256 do e-mail das contas que podem abrir a demonstração (o e-mail em si não fica no código). */
const OWNER_HASHES = [
  'aee94bb33b19adf1edbea4be8f8fa9e7d55682d66f99bf56b200eb81d67c8a49',
  '1365854723f1fac2a8fdef7f8d23a080c9e42de96ab776b36269a27057dc188c',
];

export function isDemo(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setDemo(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* sem armazenamento, a demonstração não liga */
  }
  listeners.forEach((l) => l());
}

export function useDemo(): boolean {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, isDemo);
}

/** Só as contas autorizadas veem a opção. Sem nuvem (desenvolvimento), fica liberada. */
export async function canUseDemo(email: string | undefined, cloud: boolean): Promise<boolean> {
  if (!cloud) return true;
  if (!email) return false;
  try {
    const bytes = new TextEncoder().encode(email.trim().toLowerCase());
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return OWNER_HASHES.includes(hex);
  } catch {
    return false;
  }
}

/** Se a conta atual pode abrir a demonstração. */
export function useDemoAllowed(email: string | undefined, cloud: boolean): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void canUseDemo(email, cloud).then((ok) => !cancelled && setAllowed(ok));
    return () => {
      cancelled = true;
    };
  }, [email, cloud]);
  return allowed;
}
