import { useState, type FormEvent } from 'react';
import { supabase } from '../data/supabase';
import { useTheme } from '../lib/theme';
import { DumbbellIcon } from './icons';

export function Login() {
  const theme = useTheme();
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
        : // o link de confirmação do e-mail volta para o endereço em que o app está aberto
          await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (error) {
      setMessage({ kind: 'error', text: error.message });
    } else if (mode === 'signup' && !data.session) {
      setMessage({ kind: 'info', text: 'Conta criada. Abra o link de confirmação enviado ao seu e-mail e depois entre com a senha.' });
      setMode('signin');
    }
  }

  const arena = theme === 'arena';
  const field = arena
    ? 'w-full border-b border-line bg-transparent py-3 text-lg text-ink outline-none placeholder:text-muted focus:border-accent'
    : 'w-full rounded-2xl bg-surface px-4 py-3.5 text-ink outline-none placeholder:text-muted';

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col gap-6 p-6">
      {arena ? (
        // Arena: o nome ocupa a metade de cima da tela.
        <header className="flex flex-1 flex-col justify-end">
          <h1 className="display text-[7.5rem] leading-[0.82]">
            Tá
            <br />
            <span className="text-accent">Pago</span>
          </h1>
          <p className="display mt-3 text-sm font-medium text-muted">250 dias. Um de cada vez.</p>
        </header>
      ) : (
        // Rotina: ícone, nome e uma linha de apoio.
        <header className="flex flex-1 flex-col justify-center gap-3">
          <span className="grid size-16 place-items-center rounded-3xl bg-accent text-bg">
            <DumbbellIcon className="size-9" />
          </span>
          <h1 className="display text-5xl leading-none">Tá Pago</h1>
          <p className="text-muted">Seu treino do dia, registrado em um toque.</p>
        </header>
      )}

      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 className="sr-only">{mode === 'signin' ? 'Entrar na sua conta' : 'Criar sua conta'}</h2>
        <input
          type="email"
          required
          autoComplete="email"
          aria-label="E-mail"
          placeholder="E-mail"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
        />
        <input
          type="password"
          required
          minLength={6}
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          aria-label="Senha"
          placeholder={mode === 'signin' ? 'Senha' : 'Crie uma senha (6 ou mais caracteres)'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={field}
        />

        {message && (
          <p role="alert" className={message.kind === 'error' ? 'text-sm text-danger' : 'text-sm text-accent'}>
            {message.text}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className={`mt-2 py-4 disabled:opacity-60 ${arena ? 'display bg-accent text-xl text-bg' : 'rounded-full bg-ink font-semibold text-bg'}`}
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
    </main>
  );
}
