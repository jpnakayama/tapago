import { useSyncExternalStore } from 'react';
import type { GymDB } from './db';
import { setChangeListener } from './repository';
import { syncOnce, type RemoteStore } from './sync';

export interface SyncState {
  status: 'off' | 'idle' | 'syncing' | 'offline' | 'error';
  lastSyncedAt?: string;
  error?: string;
}

let state: SyncState = { status: 'off' };
const listeners = new Set<() => void>();

function setState(next: SyncState) {
  state = next;
  listeners.forEach((l) => l());
}

let active: { db: GymDB; remote: RemoteStore } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let again = false;

async function run() {
  if (!active) return;
  if (running) {
    again = true;
    return;
  }
  if (!navigator.onLine) {
    setState({ ...state, status: 'offline' });
    return;
  }
  running = true;
  setState({ ...state, status: 'syncing', error: undefined });
  const session = active;
  try {
    await syncOnce(session.db, session.remote);
    if (active === session) setState({ status: 'idle', lastSyncedAt: new Date().toISOString() });
  } catch (e) {
    const message = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
    if (active === session) setState({ ...state, status: 'error', error: message });
  } finally {
    running = false;
    if (again) {
      again = false;
      requestSync(0);
    }
  }
}

/** Agenda uma sincronização; chamadas próximas viram uma só. */
export function requestSync(delayMs = 1500): void {
  if (!active) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void run();
  }, delayMs);
}

const onOnline = () => requestSync(0);
const onVisible = () => {
  if (document.visibilityState === 'visible') requestSync(0);
};

/** Liga a sincronização para a conta atual. Devolve a função que desliga. */
export function startSync(db: GymDB, remote: RemoteStore): () => void {
  active = { db, remote };
  setState({ status: 'idle' });
  setChangeListener(() => requestSync());
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  requestSync(0);

  return () => {
    active = null;
    if (timer) clearTimeout(timer);
    timer = null;
    setChangeListener(null);
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    setState({ status: 'off' });
  };
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
