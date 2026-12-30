import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';

const KEY = 'treinos:theme';
const BAR_COLOR: Record<Theme, string> = { dark: '#0b0d10', light: '#f6f3ef' };
const listeners = new Set<() => void>();

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/** Aplica e guarda o tema neste aparelho. O index.html reaplica antes do app carregar. */
export function setTheme(theme: Theme): void {
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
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
