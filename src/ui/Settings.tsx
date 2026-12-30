import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { requestSync, useSyncState, type SyncState } from '../data/syncManager';
import { supabase } from '../data/supabase';
import { canUseDemo, setDemo, useDemo } from '../lib/demo';
import { THEMES, setTheme, useTheme } from '../lib/theme';
import { setVoiceOn, speak, useVoiceOn, voiceSupported } from '../lib/voice';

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
const heading = 'section-title mb-2';

/** Configurações: conta, sincronização e aparência. Novas opções entram aqui. */
export function Settings({ email, onSignOut }: Props) {
  const theme = useTheme();
  const sync = useSyncState();
  const voiceOn = useVoiceOn();
  const demo = useDemo();
  const navigate = useNavigate();
  const [demoAllowed, setDemoAllowed] = useState(false);

  useEffect(() => {
    void canUseDemo(email, supabase !== null).then(setDemoAllowed);
  }, [email]);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-5 p-4 pb-32">
      <h1 className="display text-2xl">Ajustes</h1>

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
        <h2 className={heading}>Timer</h2>
        <div className={`${card} flex items-center justify-between gap-3`}>
          <div className="min-w-0">
            <p className="font-medium">Voz anunciando os exercícios</p>
            <p className="mt-1 text-sm text-muted">
              {voiceSupported() ? 'Diz o nome do exercício e avisa o descanso. Os bips continuam.' : 'Este aparelho não tem voz disponível.'}
            </p>
          </div>
          {voiceSupported() && (
            <button
              type="button"
              role="switch"
              aria-checked={voiceOn}
              aria-label="Voz anunciando os exercícios"
              onClick={() => {
                setVoiceOn(!voiceOn);
                if (!voiceOn) speak('Voz ligada');
              }}
              className={`btn shrink-0 px-4 py-2 text-sm ${voiceOn ? 'btn-primary' : 'btn-quiet'}`}
            >
              {voiceOn ? 'Ligada' : 'Desligada'}
            </button>
          )}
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
              className="btn btn-quiet shrink-0 px-4 py-2 text-sm"
            >
              Sincronizar
            </button>
          )}
        </div>
      </section>

      {(demoAllowed || demo) && (
        <section>
          <h2 className={heading}>Demonstração</h2>
          <div className={card}>
            <p className="font-medium">{demo ? 'Você está na demonstração' : 'Ver o app com um ano de uso'}</p>
            <p className="mt-1 text-sm text-muted">
              {demo
                ? 'Os dados são fictícios e ficam só neste aparelho. Seus treinos de verdade estão intactos.'
                : 'Abre o app como se fosse de alguém que treinou 2026 inteiro. Nada é enviado para a nuvem e seus dados não mudam.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setDemo(!demo);
                navigate('/');
              }}
              className={`btn mt-3 w-full ${demo ? 'btn-quiet' : 'btn-primary'}`}
            >
              {demo ? 'Sair da demonstração' : 'Abrir demonstração de 2026'}
            </button>
          </div>
        </section>
      )}

      <section>
        <h2 className={heading}>Conta</h2>
        <div className={card}>
          <p className="break-all">{email ?? 'Sem conta — o app está rodando só neste aparelho.'}</p>
          {onSignOut && !demo && (
            <button type="button" onClick={onSignOut} className="btn mt-3 w-full border border-danger/50 text-danger">
              Sair da conta
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
