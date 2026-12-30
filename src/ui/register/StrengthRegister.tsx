import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { repos } from '../../data/repository';
import { clearStrengthSession, loadStrengthSession } from '../../data/sessionStore';
import { buildQuickStrengthLog, routineMuscles, validateMuscles } from '../../domain/logs';
import type { MuscleGroup, StrengthRoutine } from '../../domain/schema';
import { sessionProgress } from '../../domain/strength';
import { formatDateKey, weekdayOfKey } from '../../lib/date';
import { useTheme } from '../../lib/theme';
import { MusclePicker, fieldClass, labelClass } from '../MusclePicker';
import { Sheet } from '../Sheet';
import { useRegisterDate } from './useRegisterDate';

/** Registrar musculação: só escolher a ficha feita. A montagem das fichas fica na aba Fichas. */
export function StrengthRegister() {
  const theme = useTheme();
  const navigate = useNavigate();
  const { date, today, query } = useRegisterDate();
  const routines = useLiveQuery(async () => (await repos.routines.list()).sort((a, b) => a.code.localeCompare(b.code)), []);
  const session = useLiveQuery(() => loadStrengthSession(), []);
  const [chosen, setChosen] = useState<StrengthRoutine | null>(null);
  const weekday = weekdayOfKey(date);
  const running = session ? routines?.find((r) => r.id === session.routineId) : undefined;
  const isToday = date === today;

  async function train(id: string) {
    if (session && session.routineId !== id) {
      const name = running ? `Treino ${running.code}` : 'outro treino';
      if (!window.confirm(`Há um ${name} em andamento. Descartar e começar este?`)) return;
      await clearStrengthSession();
    }
    navigate(`/musculacao/${id}/treinar`);
  }

  const arena = theme === 'arena';
  const canTrain = (routine: StrengthRoutine) => isToday && routine.exercises.length > 0;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <header>
        <button type="button" onClick={() => navigate(`/registrar${query}`)} className="display flex items-center gap-2 text-2xl">
          <span aria-hidden>←</span> Musculação
        </button>
        <p className="text-sm text-muted">
          {isToday ? 'Qual ficha você fez hoje?' : `Qual ficha você fez em ${formatDateKey(date, { day: 'numeric', month: 'long' })}?`}
        </p>
      </header>

      {session && running && (
        <Link
          to={`/musculacao/${running.id}/treinar`}
          className="flex items-center justify-between gap-3 rounded-2xl border border-accent/50 bg-accent/10 p-4"
        >
          <span>
            <span className="display block">Treino {running.code} em andamento</span>
            <span className="text-sm text-muted">
              {sessionProgress(session).done} de {sessionProgress(session).total} séries feitas
            </span>
          </span>
          <span className="font-semibold text-accent">Continuar ›</span>
        </Link>
      )}

      {routines?.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
          Nenhuma ficha disponível. Monte suas fichas na aba Fichas para poder registrar um treino de musculação.
        </p>
      )}

      {arena ? (
        // Arena: os blocos da tela Fichas, com Registrar e Treinar em cada um.
        <ul className="flex flex-1 flex-col gap-3">
          {routines?.map((routine) => (
            <li key={routine.id} className="relative flex max-h-52 min-h-36 flex-1 flex-col justify-between overflow-hidden bg-surface p-4">
              <span aria-hidden className="display pointer-events-none absolute -top-8 -right-1 text-[12rem] leading-none text-surface-2">
                {routine.code}
              </span>
              <div className="relative">
                <p className="display text-sm text-accent">
                  Treino {routine.code}
                  {routine.suggestedWeekdays?.includes(weekday) && ` · sugerido ${isToday ? 'hoje' : 'neste dia'}`}
                </p>
                <h2 className="display text-3xl leading-[1.05]">{routine.title}</h2>
              </div>
              <div className="relative flex gap-1.5">
                <button type="button" onClick={() => setChosen(routine)} className="display flex-[1.3] bg-accent py-3 text-bg active:opacity-80">
                  Registrar
                </button>
                {canTrain(routine) && (
                  <button type="button" onClick={() => void train(routine.id)} className="display flex-1 border border-line py-3 active:bg-surface-2">
                    Treinar
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        // Rotina: a grade da tela Fichas; tocar no cartão registra, o play abre o treino guiado.
        <ul className="grid grid-cols-2 gap-3">
          {routines?.map((routine) => {
            const suggested = routine.suggestedWeekdays?.includes(weekday) ?? false;
            return (
              <li key={routine.id} className="relative">
                <button
                  type="button"
                  onClick={() => setChosen(routine)}
                  className={`flex aspect-square w-full flex-col justify-between rounded-3xl p-4 text-left active:opacity-80 ${
                    suggested ? 'bg-accent text-bg' : 'bg-surface text-ink'
                  }`}
                >
                  <span className="display text-6xl leading-[0.85]">{routine.code}</span>
                  <span>
                    <span className="display block text-lg leading-tight">{routine.title}</span>
                    <span className={`text-xs ${suggested ? 'text-bg/80' : 'text-muted'}`}>
                      {suggested ? `sugerida ${isToday ? 'hoje' : 'neste dia'}` : 'toque para registrar'}
                    </span>
                  </span>
                </button>
                {canTrain(routine) && (
                  <button
                    type="button"
                    onClick={() => void train(routine.id)}
                    aria-label={`Treinar agora: Treino ${routine.code}, guiado série a série`}
                    className={`absolute top-3 right-3 grid size-11 place-items-center rounded-full pl-0.5 active:opacity-70 ${
                      suggested ? 'bg-bg text-accent' : 'bg-ink text-bg'
                    }`}
                  >
                    ▶
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {chosen && <QuickSheet routine={chosen} date={date} today={today} onClose={() => setChosen(null)} />}
    </main>
  );
}

function QuickSheet({ routine, date: initialDate, today, onClose }: { routine: StrengthRoutine; date: string; today: string; onClose: () => void }) {
  const navigate = useNavigate();
  const [date, setDate] = useState(initialDate);
  const [duration, setDuration] = useState('');
  const [groups, setGroups] = useState<MuscleGroup[]>(() => routineMuscles(routine));
  const [custom, setCustom] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const log = buildQuickStrengthLog(routine, { date, durationMinutes: Number(duration), notes, groups, custom });
    const problem = validateMuscles(log);
    if (problem) {
      setError(problem);
      return;
    }
    if (saving.current) return;
    saving.current = true;
    await repos.logs.save(log);
    navigate('/', { replace: true });
  }

  return (
    <Sheet title={`Treino ${routine.code} — ${routine.title}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Data
            <input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
          </label>
          <label className={labelClass}>
            Duração (min, opcional)
            <input type="number" inputMode="numeric" min={1} max={600} value={duration} onChange={(e) => setDuration(e.target.value)} className={fieldClass} />
          </label>
        </div>
        <MusclePicker
          legend="Grupos musculares (vieram da ficha)"
          groups={groups}
          custom={custom}
          onChange={(g, c) => {
            setGroups(g);
            setCustom(c);
            setError(null);
          }}
        />
        <label className={labelClass}>
          Observações (opcional)
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={fieldClass} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button type="submit" className="rounded-xl bg-accent px-4 py-3 font-semibold text-bg">
          Salvar treino
        </button>
      </form>
    </Sheet>
  );
}
