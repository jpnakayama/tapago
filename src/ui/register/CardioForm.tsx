import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { repos } from '../../data/repository';
import { CARDIO_LABEL, DIFFICULTY_LABEL, buildCardioLog, validateCardio } from '../../domain/logs';
import type { CardioActivity, Difficulty, WorkoutLog } from '../../domain/schema';
import { parseNumber } from '../../domain/strength';
import { formatDateKey } from '../../lib/date';
import { fieldClass, labelClass } from '../MusclePicker';
import { PageHeader } from './PageHeader';
import { useRegisterDate } from './useRegisterDate';

const ACTIVITIES: { id: CardioActivity; icon: string; hint: string }[] = [
  { id: 'run_walk', icon: '🏃', hint: 'Rua ou esteira' },
  { id: 'bike', icon: '🚴', hint: 'Bicicleta ou cicloergômetro' },
];
const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];

/** Registro de cardio: atividade, tempo (obrigatório), distância e dificuldade (opcionais). */
export function CardioForm() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editId = params.get('id');
  const { date: initialDate, today, query } = useRegisterDate();
  const [existing, setExisting] = useState<WorkoutLog | null>(null);
  const [loaded, setLoaded] = useState(!editId);
  const [activity, setActivity] = useState<CardioActivity>('run_walk');
  const [date, setDate] = useState(initialDate);
  const [minutes, setMinutes] = useState('');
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

  async function submit(e: FormEvent) {
    e.preventDefault();
    const input = {
      date,
      activity,
      durationMinutes: parseNumber(minutes),
      distanceKm: parseNumber(distance),
      difficulty,
      notes,
    };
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

  return (
    <main className="mx-auto max-w-md p-4 pb-10">
      <PageHeader
        title={existing ? 'Editar cardio' : 'Registrar cardio'}
        subtitle={date === today ? 'Hoje' : formatDateKey(date, { weekday: 'long', day: 'numeric', month: 'long' })}
        backTo={existing ? '/' : `/registrar${query}`}
      />

      <form onSubmit={submit} className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2 text-sm text-muted">Atividade</legend>
          <div className="grid grid-cols-2 gap-2">
            {ACTIVITIES.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={activity === a.id}
                onClick={() => setActivity(a.id)}
                className={`flex flex-col items-center gap-1 rounded-2xl border p-4 text-center ${
                  activity === a.id ? 'border-cardio bg-cardio/15' : 'border-line bg-surface'
                }`}
              >
                <span aria-hidden className="text-3xl">
                  {a.icon}
                </span>
                <span className="font-semibold">{CARDIO_LABEL[a.id]}</span>
                <span className="text-xs text-muted">{a.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Tempo (min)
            <input
              inputMode="numeric"
              value={minutes}
              onChange={(e) => {
                setMinutes(e.target.value);
                setError(null);
              }}
              placeholder="Ex.: 30"
              className={`${fieldClass} text-lg`}
            />
          </label>
          <label className={labelClass}>
            Distância (km, opcional)
            <input
              inputMode="decimal"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
              placeholder="Ex.: 5,2"
              className={`${fieldClass} text-lg`}
            />
          </label>
        </div>

        <fieldset>
          <legend className="mb-2 flex w-full items-baseline justify-between text-sm text-muted">
            <span>Dificuldade (opcional)</span>
            <span className="text-ink">{difficulty ? DIFFICULTY_LABEL[difficulty] : ''}</span>
          </legend>
          <div className="grid grid-cols-5 gap-2">
            {LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={difficulty === level}
                aria-label={`${level} de 5, ${DIFFICULTY_LABEL[level]}`}
                onClick={() => setDifficulty(difficulty === level ? undefined : level)}
                className={`rounded-xl border py-3 text-lg font-semibold tabular-nums ${
                  difficulty !== undefined && level <= difficulty ? 'border-cardio bg-cardio/20 text-ink' : 'border-line text-muted'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </fieldset>

        <label className={labelClass}>
          Data
          <input type="date" required max={today} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
        </label>

        <label className={labelClass}>
          Observações (opcional)
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={fieldClass} />
        </label>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <button type="submit" className="rounded-xl bg-accent px-4 py-3.5 font-semibold text-bg">
          Salvar
        </button>

        {existing &&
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
            <button type="button" onClick={() => setConfirmDelete(true)} className="py-2 text-sm text-danger">
              Excluir este treino
            </button>
          ))}
      </form>
    </main>
  );
}
