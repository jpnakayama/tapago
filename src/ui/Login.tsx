import { useState, type FormEvent } from 'react';
import { supabase } from '../data/supabase';

export function Login({ onGuest }: { onGuest: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage(null);
    const credentials = { email: email.trim(), password };
    const { data, error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp(credentials);
    setBusy(false);
    if (error) {
      setMessage({ kind: 'error', text: error.message });
    } else if (mode === 'signup' && !data.session) {
      setMessage({ kind: 'info', text: 'Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.' });
      setMode('signin');
    }
  }

  const field = 'w-full rounded-xl border border-line bg-surface px-4 py-3 text-ink outline-none focus:border-accent';

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <header>
        <h1 className="text-3xl font-bold">Treinos</h1>
        <p className="mt-1 text-muted">{mode === 'signin' ? 'Entre na sua conta' : 'Crie sua conta'}</p>
      </header>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm text-muted">
          E-mail
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-muted">
          Senha
          <input
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={field}
          />
        </label>

        {message && (
          <p role="alert" className={message.kind === 'error' ? 'text-sm text-danger' : 'text-sm text-accent'}>
            {message.text}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-2 rounded-xl bg-accent px-4 py-3 font-semibold text-bg disabled:opacity-60"
        >
          {busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : 'Criar conta'}
        </button>
      </form>

      <button
        type="button"
        onClick={() => {
          setMode(mode === 'signin' ? 'signup' : 'signin');
          setMessage(null);
        }}
        className="text-sm text-muted underline"
      >
        {mode === 'signin' ? 'Ainda não tenho conta' : 'Já tenho conta'}
      </button>

      <div className="border-t border-line pt-4 text-center">
        <button type="button" onClick={onGuest} className="text-sm text-muted underline">
          Usar sem conta por enquanto
        </button>
        <p className="mt-1 text-xs text-muted">Os dados ficam só neste aparelho e não vão para a conta depois.</p>
      </div>
    </main>
  );
}
