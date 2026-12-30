import { requestSync, useSyncState, type SyncState } from '../data/syncManager';
import { THEMES, setTheme, useTheme } from '../lib/theme';
import { PageHeader } from './register/PageHeader';

const SYNC_LABEL: Record<SyncState['status'], string> = {
  off: 'Dados só neste aparelho',
  idle: 'Sincronizado',
  syncing: 'Sincronizando…',
  offline: 'Sem internet — salvo no aparelho',
  error: 'Falha ao sincronizar',
};

interface Props {
  email?: string;
  /** Ausente quando o app roda sem nuvem (não há conta de onde sair). */
  onSignOut?: () => void;
}

const card = 'rounded-2xl border border-line bg-surface p-4';
const heading = 'mb-2 text-sm font-semibold uppercase tracking-wide text-muted';

/** Configurações: conta, sincronização e aparência. Novas opções entram aqui. */
export function Settings({ email, onSignOut }: Props) {
  const theme = useTheme();
  const sync = useSyncState();

  return (
    <main className="mx-auto flex max-w-md flex-col gap-5 p-4 pb-32">
      <PageHeader title="Configurações" backTo="/" />

      <section>
        <h2 className={heading}>Tema</h2>
        <div className="grid grid-cols-2 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={theme === t.id}
              onClick={() => setTheme(t.id)}
              className={`rounded-2xl border p-4 text-left ${theme === t.id ? 'border-accent bg-accent/10' : 'border-line bg-surface'}`}
            >
              <span className="display block text-xl">{t.name}</span>
              <span className="mt-1 block text-sm text-muted">{t.hint}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className={heading}>Sincronização</h2>
        <div className={`${card} flex items-center justify-between gap-3`}>
          <div className="min-w-0">
            <p className={sync.status === 'error' ? 'font-medium text-danger' : 'font-medium'}>{SYNC_LABEL[sync.status]}</p>
            {sync.status === 'error' && sync.error && <p className="mt-1 text-sm break-words text-muted">{sync.error}</p>}
            {sync.status !== 'error' && sync.lastSyncedAt && (
              <p className="mt-1 text-sm text-muted">
                Última vez às {new Date(sync.lastSyncedAt).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}
              </p>
            )}
          </div>
          {sync.status !== 'off' && (
            <button
              type="button"
              onClick={() => requestSync(0)}
              disabled={sync.status === 'syncing'}
              className="shrink-0 rounded-lg bg-surface-2 px-3 py-2 text-sm disabled:opacity-50"
            >
              Sincronizar
            </button>
          )}
        </div>
      </section>

      <section>
        <h2 className={heading}>Conta</h2>
        <div className={card}>
          <p className="break-all">{email ?? 'Sem conta — o app está rodando só neste aparelho.'}</p>
          {onSignOut && (
            <button type="button" onClick={onSignOut} className="mt-3 w-full rounded-xl border border-danger/50 py-3 font-medium text-danger">
              Sair da conta
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
