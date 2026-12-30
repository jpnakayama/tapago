import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { repos } from '../../data/repository';
import { MUSCLE_GROUPS, type FreeStepType, type FreeTimerStep, type FreeWorkoutTemplate, type MuscleGroup } from '../../domain/schema';
import { newId } from '../../lib/date';
import { MusclePicker, chipClass, fieldClass, labelClass } from '../MusclePicker';
import { formatDuration } from './format';

/** Bloco em edição: a duração fica como texto até salvar. */
interface StepDraft {
  id: string;
  type: FreeStepType;
  label: string;
  seconds: string;
  muscleGroups: MuscleGroup[];
  instructions: string;
}

const QUICK_SECONDS = [10, 15, 20, 30, 45, 60, 90, 120];

const toDraft = (s: FreeTimerStep): StepDraft => ({
  id: s.id,
  type: s.type,
  label: s.label,
  seconds: String(s.durationSeconds),
  muscleGroups: s.muscleGroups ?? [],
  instructions: s.instructions ?? '',
});

const blankStep = (type: FreeStepType): StepDraft => ({
  id: newId(),
  type,
  label: type === 'rest' ? 'Intervalo' : '',
  seconds: type === 'rest' ? '10' : '30',
  muscleGroups: [],
  instructions: '',
});

const seconds = (text: string) => Math.max(0, Math.round(Number(text) || 0));

/** Construtor de circuito: blocos de exercício e intervalo com durações independentes × séries. */
export function FreeEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [source, setSource] = useState<FreeWorkoutTemplate | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rounds, setRounds] = useState('3');
  const [between, setBetween] = useState('0');
  const [steps, setSteps] = useState<StepDraft[]>([]);
  const [groups, setGroups] = useState<MuscleGroup[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saving = useRef(false);

  useEffect(() => {
    void (async () => {
      const template = id ? await repos.templates.get(id) : undefined;
      if (template) {
        setSource(template);
        setName(template.name);
        setDescription(template.description ?? '');
        setRounds(String(template.rounds));
        setBetween(String(template.restBetweenRoundsSeconds ?? 0));
        setSteps(template.steps.map(toDraft));
        setGroups(template.defaultMuscleGroups);
      } else {
        const first = blankStep('exercise');
        setSteps([first, blankStep('rest')]);
        setOpenId(first.id);
      }
      setLoaded(true);
    })();
  }, [id]);

  const isPreset = source?.isSystemPreset ?? false;
  const perRound = steps.reduce((sum, s) => sum + seconds(s.seconds), 0);
  const roundCount = Math.max(1, Math.round(Number(rounds) || 1));
  const total = perRound * roundCount + seconds(between) * (roundCount - 1);
  const fromSteps = MUSCLE_GROUPS.filter((g) => steps.some((s) => s.type === 'exercise' && s.muscleGroups.includes(g)));

  function patch(stepId: string, change: Partial<StepDraft>) {
    setError(null);
    setSteps((list) => list.map((s) => (s.id === stepId ? { ...s, ...change } : s)));
  }

  function move(index: number, delta: number) {
    setSteps((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });
  }

  function add(type: FreeStepType) {
    const step = blankStep(type);
    setSteps([...steps, step]);
    setOpenId(step.id);
  }

  function duplicate(index: number) {
    const copy = { ...steps[index], id: newId() };
    setSteps([...steps.slice(0, index + 1), copy, ...steps.slice(index + 1)]);
    setOpenId(copy.id);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!steps.some((s) => s.type === 'exercise')) {
      setError('O circuito precisa de ao menos um bloco de exercício.');
      return;
    }
    const invalid = steps.find((s) => !s.label.trim() || seconds(s.seconds) < 1);
    if (invalid) {
      setOpenId(invalid.id);
      setError('Todo bloco precisa de nome e duração de ao menos 1 segundo.');
      return;
    }
    // toque duplo em Salvar não pode gravar duas vezes
    if (saving.current) return;
    saving.current = true;
    await repos.templates.save({
      ...source,
      name: name.trim(),
      description: description.trim() || undefined,
      category: source && !isPreset ? source.category : 'custom',
      equipmentNeeded: source?.equipmentNeeded ?? false,
      rounds: roundCount,
      restBetweenRoundsSeconds: seconds(between),
      steps: steps.map((s) => ({
        id: s.id,
        type: s.type,
        label: s.label.trim(),
        durationSeconds: seconds(s.seconds),
        muscleGroups: s.type === 'exercise' && s.muscleGroups.length ? s.muscleGroups : undefined,
        instructions: s.instructions.trim() || undefined,
      })),
      // Sem escolha explícita, usa os grupos marcados nos blocos.
      defaultMuscleGroups: groups.length ? groups : fromSteps,
      isSystemPreset: false,
    });
    navigate('/livre');
  }

  async function remove() {
    if (source && !isPreset) await repos.templates.remove(source.id);
    navigate('/livre');
  }

  if (!loaded) return null;
  const small = 'rounded-lg bg-surface-2 px-3 py-2 text-sm disabled:opacity-30';

  return (
    <main className="mx-auto max-w-md p-4 pb-10">
      <header className="mb-4 flex items-center gap-3">
        <button type="button" onClick={() => navigate('/livre')} aria-label="Voltar" className="grid size-10 place-items-center rounded-full bg-surface-2 text-lg">
          ‹
        </button>
        <h1 className="text-xl font-bold">{!source ? 'Novo circuito' : isPreset ? 'Personalizar circuito' : 'Editar circuito'}</h1>
      </header>

      {isPreset && (
        <p className="mb-4 rounded-xl border border-line bg-surface p-3 text-sm text-muted">
          Este é um circuito pronto. Ao salvar, é criada uma cópia em Meus circuitos e o original continua igual.
        </p>
      )}

      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={labelClass}>
          Nome
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Circuito 120/30" className={fieldClass} />
        </label>
        <label className={labelClass}>
          Descrição (opcional)
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={fieldClass} />
        </label>

        <section>
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Blocos de uma série</h2>
          <p className="mb-2 text-xs text-muted">Executados nesta ordem; cada bloco tem a própria duração.</p>
          <ol className="flex flex-col gap-2">
            {steps.map((step, index) => {
              const open = openId === step.id;
              const isExercise = step.type === 'exercise';
              return (
                <li key={step.id} className="rounded-2xl border border-line bg-surface">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : step.id)}
                    className="flex w-full items-center gap-3 p-4 text-left"
                  >
                    <span className={`h-9 w-1.5 shrink-0 rounded-full ${isExercise ? 'bg-free' : 'bg-strength'}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{step.label.trim() || `Exercício ${index + 1}`}</span>
                      <span className="text-sm text-muted">{isExercise ? 'Exercício' : 'Intervalo'}</span>
                    </span>
                    <span className="text-lg font-semibold tabular-nums">{formatDuration(seconds(step.seconds))}</span>
                    <span className="text-muted">{open ? '▴' : '▾'}</span>
                  </button>

                  {open && (
                    <div className="flex flex-col gap-3 border-t border-line p-4">
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-bg p-1">
                        {(['exercise', 'rest'] as const).map((type) => (
                          <button
                            key={type}
                            type="button"
                            aria-pressed={step.type === type}
                            onClick={() =>
                              patch(step.id, {
                                type,
                                label: type === 'rest' && !step.label.trim() ? 'Intervalo' : step.label,
                              })
                            }
                            className={`rounded-lg py-2 text-sm font-medium ${step.type === type ? 'bg-surface-2 text-ink' : 'text-muted'}`}
                          >
                            {type === 'exercise' ? 'Exercício' : 'Intervalo'}
                          </button>
                        ))}
                      </div>
                      <label className={labelClass}>
                        Nome
                        <input
                          value={step.label}
                          onChange={(e) => patch(step.id, { label: e.target.value })}
                          placeholder={isExercise ? 'Ex.: Polichinelo' : 'Intervalo'}
                          className={fieldClass}
                        />
                      </label>
                      <label className={labelClass}>
                        Duração (segundos)
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={3600}
                          value={step.seconds}
                          onChange={(e) => patch(step.id, { seconds: e.target.value })}
                          className={fieldClass}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {QUICK_SECONDS.map((q) => (
                          <button key={q} type="button" onClick={() => patch(step.id, { seconds: String(q) })} className={chipClass(seconds(step.seconds) === q)}>
                            {q}s
                          </button>
                        ))}
                      </div>
                      {isExercise && (
                        <>
                          <MusclePicker
                            legend="Grupos musculares do bloco (opcional)"
                            allowCustom={false}
                            groups={step.muscleGroups}
                            custom={[]}
                            onChange={(g) => patch(step.id, { muscleGroups: g })}
                          />
                          <label className={labelClass}>
                            Instruções (opcional)
                            <input value={step.instructions} onChange={(e) => patch(step.id, { instructions: e.target.value })} className={fieldClass} />
                          </label>
                        </>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={index === 0} onClick={() => move(index, -1)} className={small}>
                          ↑ Subir
                        </button>
                        <button type="button" disabled={index === steps.length - 1} onClick={() => move(index, 1)} className={small}>
                          ↓ Descer
                        </button>
                        <button type="button" onClick={() => duplicate(index)} className={small}>
                          Duplicar
                        </button>
                        <button type="button" onClick={() => setSteps(steps.filter((s) => s.id !== step.id))} className={`${small} ml-auto text-danger`}>
                          Remover
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => add('exercise')} className="rounded-xl border border-dashed border-line py-3 text-sm text-muted">
              + Exercício
            </button>
            <button type="button" onClick={() => add('rest')} className="rounded-xl border border-dashed border-line py-3 text-sm text-muted">
              + Intervalo
            </button>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Séries
            <input type="number" inputMode="numeric" min={1} max={50} required value={rounds} onChange={(e) => setRounds(e.target.value)} className={fieldClass} />
          </label>
          <label className={labelClass}>
            Descanso entre séries (s)
            <input type="number" inputMode="numeric" min={0} max={600} value={between} onChange={(e) => setBetween(e.target.value)} className={fieldClass} />
          </label>
        </div>

        <p className="rounded-xl bg-surface p-3 text-sm text-muted">
          Cada série: <span className="text-ink">{formatDuration(perRound)}</span> · Total:{' '}
          <span className="font-semibold text-accent">{formatDuration(total)}</span>
        </p>

        <div>
          <MusclePicker
            legend="Grupos musculares do treino (pré-preenchem o registro)"
            allowCustom={false}
            groups={groups}
            custom={[]}
            onChange={(g) => setGroups(g)}
          />
          {groups.length === 0 && fromSteps.length > 0 && (
            <p className="mt-2 text-xs text-muted">Sem seleção, serão usados os dos blocos: {fromSteps.join(', ')}.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <button type="submit" className="rounded-xl bg-accent px-4 py-3 font-semibold text-bg">
          {isPreset ? 'Salvar como meu circuito' : 'Salvar circuito'}
        </button>

        {source &&
          !isPreset &&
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
              Excluir este circuito
            </button>
          ))}
      </form>
    </main>
  );
}
