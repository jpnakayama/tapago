import { useSyncExternalStore } from 'react';

export type Theme = 'arena' | 'rotina';

export const THEMES: { id: Theme; name: string; hint: string }[] = [
  { id: 'arena', name: 'Arena', hint: 'Escuro, números gigantes, cara de placar' },
  { id: 'rotina', name: 'Rotina', hint: 'Claro, arredondado, foco na semana' },
];

const KEY = 'treinos:theme';
const BAR_COLOR: Record<Theme, string> = { arena: '#0e0e0e', rotina: '#f3efe8' };
const listeners = new Set<() => void>();

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'rotina' ? 'rotina' : 'arena';
}

/** Aplica e guarda o tema neste aparelho. O index.html reaplica antes do app carregar. */
export function setTheme(theme: Theme): void {
  if (theme === 'rotina') document.documentElement.dataset.theme = 'rotina';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOR[theme]);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* armazenamento indisponível: vale só para esta sessão */
  }
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getTheme);
}
