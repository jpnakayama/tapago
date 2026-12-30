import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { repos } from '../../data/repository';
import { DIFFICULTY_LABEL, buildCardioLog, validateCardio } from '../../domain/logs';
import type { CardioActivity, Difficulty, WorkoutLog } from '../../domain/schema';
import { parseNumber } from '../../domain/strength';
import { formatDateKey } from '../../lib/date';
import { useTheme } from '../../lib/theme';
import { useRegisterDate } from './useRegisterDate';

const ACTIVITIES: { id: CardioActivity; label: string }[] = [
  { id: 'run_walk', label: 'Corrida' },
  { id: 'bike', label: 'Bike' },
];
const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];
const STEP_MINUTES = 5;

/**
 * Registro de cardio: atividade, tempo (obrigatório), distância e dificuldade (opcionais).
 * O tempo é o destaque da tela e se ajusta por toque, sem abrir o teclado.
 */
export function CardioForm() {
  const theme = useTheme();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editId = params.get('id');
  const { date: initialDate, today, query } = useRegisterDate();
  const [existing, setExisting] = useState<WorkoutLog | null>(null);
  const [loaded, setLoaded] = useState(!editId);
  const [activity, setActivity] = useState<CardioActivity>('run_walk');
  const [date, setDate] = useState(initialDate);
  const [minutes, setMinutes] = useState('30');
  const [distance, setDistance] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | undefined>();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    if (!editId) return;
    void repos.logs.get(editId).then((log) => {
      if (log) {
        setExisting(log);
        setActivity(log.cardioActivity ?? 'run_walk');
        setDate(log.date);
        setMinutes(log.durationMinutes?.toString() ?? '');
        setDistance(log.distanceKm === undefined ? '' : String(log.distanceKm).replace('.', ','));
        setDifficulty(log.difficulty);
        setNotes(log.notes ?? '');
      }
      setLoaded(true);
    });
  }, [editId]);

  function stepMinutes(delta: number) {
    setError(null);
    setMinutes(String(Math.max(0, Math.round(parseNumber(minutes) ?? 0) + delta)));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const input = { date, activity, durationMinutes: parseNumber(minutes), distanceKm: parseNumber(distance), difficulty, notes };
    const problem = validateCardio(input);
    if (problem) {
      setError(problem);
      return;
    }
    if (saving.current) return;
    saving.current = true;
    await repos.logs.save({ ...existing, ...buildCardioLog(input) });
    navigate('/', { replace: true });
  }

  async function remove() {
    if (existing) await repos.logs.remove(existing.id);
    navigate('/', { replace: true });
  }

  if (!loaded) return null;

  const arena = theme === 'arena';
  const title = existing ? 'Editar cardio' : 'Cardio';
  const when = date === today ? 'hoje' : formatDateKey(date, { day: 'numeric', month: 'short' });
  const back = () => navigate(existing ? '/' : `/registrar${query}`);
  const pickDifficulty = (level: Difficulty) => setDifficulty(difficulty === level ? undefined : level);

  const minutesInput = (className: string) => (
    <input
      inputMode="numeric"
      aria-label="Tempo em minutos"
      value={minutes}
      onChange={(e) => {
        setMinutes(e.target.value.replace(/[^\d]/g, '').slice(0, 3));
        setError(null);
      }}
      className={`display w-full min-w-0 bg-transparent text-center tabular-nums outline-none ${className}`}
    />
  );

  const distanceInput = (className: string) => (
    <input
      inputMode="decimal"
      aria-label="Distância em quilômetros"
      placeholder="–"
      value={distance}
      onChange={(e) => setDistance(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
      className={`display min-w-0 bg-transparent tabular-nums outline-none placeholder:text-muted ${className}`}
    />
  );

  const extras: ReactNode = (
    <>
      <label className="flex items-center justify-between gap-3 text-sm text-muted">
        Data
        <input
          type="date"
          required
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={`bg-surface px-3 py-2 text-ink outline-none ${arena ? '' : 'rounded-xl'}`}
        />
      </label>
      <input
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Observações (opcional)"
        aria-label="Observações"
        className={`w-full bg-surface px-4 py-3 text-ink outline-none placeholder:text-muted ${arena ? '' : 'rounded-2xl'}`}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </>
  );

  const removal: ReactNode =
    existing &&
    (confirmDelete ? (
      <div className="flex gap-2">
        <button type="button" onClick={remove} className="flex-1 rounded-xl bg-danger px-4 py-3 font-semibold text-bg">
          Excluir de vez
        </button>
        <button type="button" onClick={() => setConfirmDelete(false)} className="flex-1 rounded-xl bg-surface-2 px-4 py-3">
          Cancelar
        </button>
      </div>
    ) : (
      <button type="button" onClick={() => setConfirmDelete(true)} className="py-1 text-sm text-danger">
        Excluir este treino
      </button>
    ));

  // Arena: tempo como número gigante com − e +, dificuldade em barra de cinco segmentos.
  if (arena) {
    const step = 'grid size-12 shrink-0 place-items-center border border-line text-2xl active:bg-surface-2';
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col p-4 pb-6">
        <form onSubmit={submit} className="flex flex-1 flex-col gap-5">
          <header className="flex items-center justify-between gap-3">
            <button type="button" onClick={back} className="display flex items-center gap-2 text-2xl">
              <span aria-hidden>←</span> {title}
            </button>
            <span className="text-sm text-muted">{when}</span>
          </header>

          <div className="grid grid-cols-2 gap-1" role="group" aria-label="Atividade">
            {ACTIVITIES.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={activity === a.id}
                onClick={() => setActivity(a.id)}
                className={`display py-3 text-lg ${activity === a.id ? 'bg-cardio text-bg' : 'bg-surface text-muted'}`}
              >
                {a.label}
              </button>
            ))}
          </div>

          <div className="flex flex-1 flex-col items-center justify-center py-2">
            <p className="display text-sm font-medium text-muted">Tempo</p>
            <div className="flex w-full items-center gap-2">
              <button type="button" onClick={() => stepMinutes(-STEP_MINUTES)} aria-label={`Menos ${STEP_MINUTES} minutos`} className={step}>
                −
              </button>
              {minutesInput('text-[8.5rem] leading-[0.9] text-accent')}
              <button type="button" onClick={() => stepMinutes(STEP_MINUTES)} aria-label={`Mais ${STEP_MINUTES} minutos`} className={step}>
                +
              </button>
            </div>
            <p className="display text-sm font-medium">Minutos</p>
          </div>

          <label className="flex items-center justify-between gap-3 border-y border-line py-3">
            <span className="display text-sm font-medium text-muted">Distância</span>
            <span className="flex items-baseline gap-1.5">
              {distanceInput('w-24 text-right text-3xl')}
              <span className="display text-sm text-muted">km</span>
            </span>
          </label>

          <div>
            <div className="display mb-2 flex items-baseline justify-between text-sm font-medium">
              <span className="text-muted">Dificuldade</span>
              <span>{difficulty ? DIFFICULTY_LABEL[difficulty] : 'opcional'}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {LEVELS.map((level) => {
                const on = difficulty !== undefined && level <= difficulty;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={difficulty === level}
                    aria-label={`${level} de 5, ${DIFFICULTY_LABEL[level]}`}
                    onClick={() => pickDifficulty(level)}
                    className={`display h-11 text-lg ${on ? 'bg-cardio text-bg' : 'bg-surface-2 text-muted'}`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </div>

          {extras}
          <button type="submit" className="display bg-accent py-4 text-xl text-bg">
            Salvar
          </button>
          {removal}
        </form>
      </main>
    );
  }

  // Rotina: tempo num cartão roxo com −5 e +5; distância e dificuldade em dois cartões.
  const round = 'grid size-12 shrink-0 place-items-center rounded-full bg-surface text-sm font-semibold active:opacity-70';
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col p-4 pb-6">
      <form onSubmit={submit} className="flex flex-1 flex-col gap-4">
        <header className="flex items-center justify-between gap-3">
          <button type="button" onClick={back} className="display flex items-center gap-2 text-2xl">
            <span aria-hidden>←</span> {title}
          </button>
          <div className="flex rounded-full bg-surface p-1" role="group" aria-label="Atividade">
            {ACTIVITIES.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={activity === a.id}
                onClick={() => setActivity(a.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${activity === a.id ? 'bg-ink text-bg' : 'text-muted'}`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </header>

        <section className="flex flex-col items-center gap-1 rounded-3xl bg-cardio/15 p-5">
          <p className="text-sm font-medium text-cardio">Tempo · {when}</p>
          <div className="flex w-full items-center gap-2">
            <button type="button" onClick={() => stepMinutes(-STEP_MINUTES)} aria-label={`Menos ${STEP_MINUTES} minutos`} className={round}>
              −{STEP_MINUTES}
            </button>
            {minutesInput('text-8xl leading-none')}
            <button type="button" onClick={() => stepMinutes(STEP_MINUTES)} aria-label={`Mais ${STEP_MINUTES} minutos`} className={round}>
              +{STEP_MINUTES}
            </button>
          </div>
          <p className="text-sm font-medium text-cardio">minutos</p>
        </section>

        <div className="grid grid-cols-2 gap-3">
          <label className="rounded-2xl bg-surface p-4">
            <span className="block text-sm text-muted">Distância</span>
            <span className="flex items-baseline gap-1.5">
              {distanceInput('w-full text-3xl')}
              <span className="text-sm text-muted">km</span>
            </span>
          </label>
          <div className="rounded-2xl bg-surface p-4">
            <span className="block text-sm text-muted">Dificuldade</span>
            <span className="display text-3xl">{difficulty ?? '–'}</span> <span className="text-sm text-muted">de 5</span>
          </div>
        </div>

        <div>
          <div className="grid grid-cols-5 gap-2">
            {LEVELS.map((level) => {
              const on = difficulty !== undefined && level <= difficulty;
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={difficulty === level}
                  aria-label={`${level} de 5, ${DIFFICULTY_LABEL[level]}`}
                  onClick={() => pickDifficulty(level)}
                  className={`grid aspect-square place-items-center rounded-full text-lg font-semibold ${on ? 'bg-cardio text-bg' : 'bg-surface text-muted'}`}
                >
                  {level}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-center text-sm text-muted">{difficulty ? DIFFICULTY_LABEL[difficulty] : 'Dificuldade é opcional'}</p>
        </div>

        {extras}
        <button type="submit" className="mt-auto rounded-full bg-accent py-4 font-semibold text-bg">
          Salvar
        </button>
        {removal}
      </form>
    </main>
  );
}
