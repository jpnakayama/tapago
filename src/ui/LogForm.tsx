import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type FormEvent } from 'react';
import { templateTotalSeconds } from '../data/presets';
import { repos } from '../data/repository';
import { freeLogDefaults, normalizeMuscles, validateMuscles } from '../domain/logs';
import { musclesFromExercises } from '../domain/muscles';
import type { MuscleGroup, WorkoutLog, WorkoutMode } from '../domain/schema';
import { MODE_LABEL } from './modes';
import { MusclePicker, fieldClass as field, labelClass as label } from './MusclePicker';
import { Sheet } from './Sheet';

interface Props {
  /** Data inicial (YYYY-MM-DD) para um registro novo. */
  date: string;
  today: string;
  /** Preenchido ao editar um registro existente. */
  log?: WorkoutLog;
  /** Modalidade inicial de um registro novo. */
  initialMode?: 'strength' | 'free';
  onClose: () => void;
  onSaved: (date: string) => void;
}

/** Registro manual (e edição retroativa) de um treino em qualquer data até hoje. */
export function LogForm({ date: initialDate, today, log, initialMode = 'strength', onClose, onSaved }: Props) {
  const [date, setDate] = useState(log?.date ?? initialDate);
  const [mode, setMode] = useState<WorkoutMode>(log?.mode ?? initialMode);
  const [sourceId, setSourceId] = useState(log?.strengthRoutineId ?? log?.freeTemplateId ?? '');
  const [title, setTitle] = useState(log?.title ?? '');
  const [duration, setDuration] = useState(log?.durationMinutes?.toString() ?? '');
  const [groups, setGroups] = useState<MuscleGroup[]>(log?.muscleGroups ?? []);
  const [custom, setCustom] = useState<string[]>(log?.customMuscleLabels ?? []);
  const [notes, setNotes] = useState(log?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saving = useRef(false);

  const routines = useLiveQuery(() => repos.routines.list(), []) ?? [];
  const templates = useLiveQuery(() => repos.templates.list(), []) ?? [];
  const sources =
    mode === 'strength'
      ? routines.map((r) => ({ id: r.id, name: r.title }))
      : templates.map((t) => ({ id: t.id, name: t.name }));

  function changeMode(next: WorkoutMode) {
    if (next === mode) return;
    setMode(next);
    setSourceId('');
  }

  /** Escolher uma ficha ou circuito pré-preenche título, grupos e duração (tudo ajustável). */
  function changeSource(id: string) {
    setSourceId(id);
    setError(null);
    if (mode === 'strength') {
      const routine = routines.find((r) => r.id === id);
      if (!routine) return;
      setTitle(routine.title);
      setGroups(musclesFromExercises(routine.exercises));
    } else {
      const template = templates.find((t) => t.id === id);
      if (!template) return;
      setTitle(template.name);
      setGroups(freeLogDefaults(template));
      setDuration(String(Math.ceil(templateTotalSeconds(template) / 60)));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const muscles = normalizeMuscles(groups, custom);
    const problem = validateMuscles(muscles);
    if (problem) {
      setError(problem);
      return;
    }
    // toque duplo em Salvar não pode gravar duas vezes
    if (saving.current) return;
    saving.current = true;
    const minutes = Number(duration);
    await repos.logs.save({
      ...log,
      date,
      mode,
      title: title.trim(),
      durationMinutes: duration && minutes > 0 ? Math.round(minutes) : undefined,
      notes: notes.trim() || undefined,
      muscleGroups: muscles.muscleGroups,
      customMuscleLabels: muscles.customMuscleLabels,
      strengthRoutineId: mode === 'strength' && sourceId ? sourceId : undefined,
      freeTemplateId: mode === 'free' && sourceId ? sourceId : undefined,
      strengthSets: mode === 'strength' ? log?.strengthSets : undefined,
      freeCompletedRounds: mode === 'free' ? log?.freeCompletedRounds : undefined,
      freeStepsSnapshot: mode === 'free' ? log?.freeStepsSnapshot : undefined,
    });
    onSaved(date);
  }

  async function remove() {
    if (!log) return;
    await repos.logs.remove(log.id);
    onSaved(log.date);
  }

  return (
    <Sheet title={log ? 'Editar treino' : 'Registrar treino'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={label}>
          Data
          <input
            type="date"
            required
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={field}
          />
        </label>

        <fieldset>
          <legend className="mb-1 text-sm text-muted">Modalidade</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-bg p-1">
            {(['strength', 'free'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => changeMode(m)}
                className={`rounded-lg py-2.5 text-sm font-medium ${mode === m ? 'bg-surface-2 text-ink' : 'text-muted'}`}
              >
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </fieldset>

        {sources.length > 0 && (
          <label className={label}>
            {mode === 'strength' ? 'Ficha (opcional)' : 'Circuito (opcional)'}
            <select value={sourceId} onChange={(e) => changeSource(e.target.value)} className={field}>
              <option value="">Nenhum</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className={label}>
          Título
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={mode === 'strength' ? 'Ex.: Treino A' : 'Ex.: Corrida, Circuito core'}
            className={field}
          />
        </label>

        <label className={label}>
          Duração em minutos (opcional)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={600}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            className={field}
          />
        </label>

        <MusclePicker
          groups={groups}
          custom={custom}
          onChange={(g, c) => {
            setGroups(g);
            setCustom(c);
            setError(null);
          }}
        />

        <label className={label}>
          Observações (opcional)
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={field} />
        </label>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <button type="submit" className="rounded-xl bg-accent px-4 py-3 font-semibold text-bg">
          Salvar
        </button>

        {log &&
          (confirmDelete ? (
            <div className="flex gap-2">
              <button type="button" onClick={remove} className="flex-1 rounded-xl bg-danger px-4 py-3 font-semibold text-bg">
                Excluir de vez
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-xl bg-surface-2 px-4 py-3"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="py-2 text-sm text-danger">
              Excluir este treino
            </button>
          ))}
      </form>
    </Sheet>
  );
}
