import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { repos } from '../../data/repository';
import { clearStrengthSession, loadStrengthSession } from '../../data/sessionStore';
import { buildQuickStrengthLog, routineMuscles, validateMuscles } from '../../domain/logs';
import type { MuscleGroup, StrengthRoutine } from '../../domain/schema';
import { sessionProgress } from '../../domain/strength';
import { formatDateKey, weekdayOfKey } from '../../lib/date';
import { MusclePicker, fieldClass, labelClass } from '../MusclePicker';
import { Sheet } from '../Sheet';
import { PageHeader } from './PageHeader';
import { useRegisterDate } from './useRegisterDate';

/** Registrar musculação: só escolher a ficha feita. A montagem das fichas fica na aba Fichas. */
export function StrengthRegister() {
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

  return (
    <main className="mx-auto max-w-md p-4 pb-28">
      <PageHeader
        title="Registrar musculação"
        subtitle={isToday ? 'Qual ficha você fez hoje?' : `Qual ficha você fez em ${formatDateKey(date, { day: 'numeric', month: 'long' })}?`}
        backTo={`/registrar${query}`}
      />

      {session && running && (
        <Link
          to={`/musculacao/${running.id}/treinar`}
          className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-accent/50 bg-accent/10 p-4"
        >
          <span>
            <span className="block font-semibold">Treino {running.code} em andamento</span>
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

      <ul className="flex flex-col gap-3">
        {routines?.map((routine) => {
          const muscles = routineMuscles(routine);
          const suggested = routine.suggestedWeekdays?.includes(weekday);
          return (
            <li key={routine.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-strength/15 text-xl font-bold text-strength">
                  {routine.code}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">{routine.title}</h2>
                  <p className="text-sm text-muted">{muscles.join(', ') || 'Sem exercícios'}</p>
                  {suggested && <p className="mt-1 text-xs text-accent">Sugerida para {isToday ? 'hoje' : 'este dia'}</p>}
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => setChosen(routine)} className="flex-1 rounded-xl bg-accent px-4 py-3 font-semibold text-bg">
                  Registrar
                </button>
                {isToday && routine.exercises.length > 0 && (
                  <button type="button" onClick={() => void train(routine.id)} className="rounded-xl bg-surface-2 px-4 py-3">
                    Treinar agora
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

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
