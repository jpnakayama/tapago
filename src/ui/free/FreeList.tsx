import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SYSTEM_PRESETS, templateTotalSeconds } from '../../data/presets';
import { repos } from '../../data/repository';
import type { FreeWorkoutTemplate } from '../../domain/schema';
import { formatDateKey } from '../../lib/date';
import { LogForm } from '../LogForm';
import { chipClass } from '../MusclePicker';
import { useRegisterDate } from '../register/useRegisterDate';
import { CATEGORY_LABEL, formatDuration } from './format';

type Filter = 'all' | FreeWorkoutTemplate['category'];
const FILTERS: Filter[] = ['all', 'tabata', 'bodyweight_hiit', 'core', 'mobility'];

function TemplateCard({ template }: { template: FreeWorkoutTemplate }) {
  const exercises = template.steps.filter((s) => s.type === 'exercise').length;
  return (
    <li className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{template.name}</h3>
        <span className="shrink-0 text-sm tabular-nums text-free">{formatDuration(templateTotalSeconds(template))}</span>
      </div>
      {template.description && <p className="mt-1 text-sm text-muted">{template.description}</p>}
      <p className="mt-2 text-xs text-muted">
        {[
          CATEGORY_LABEL[template.category],
          template.rounds === 1 ? '1 série' : `${template.rounds} séries`,
          exercises === 1 ? '1 exercício' : `${exercises} exercícios`,
          template.defaultMuscleGroups.join(', '),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <div className="mt-3 flex gap-2">
        <Link
          to={`/livre/${template.id}/timer`}
          className="flex-1 rounded-xl bg-accent px-4 py-3 text-center font-semibold text-bg"
        >
          Iniciar
        </Link>
        <Link to={`/livre/${template.id}/editar`} className="rounded-xl bg-surface-2 px-4 py-3">
          {template.isSystemPreset ? 'Personalizar' : 'Editar'}
        </Link>
      </div>
    </li>
  );
}

export function FreeList() {
  const navigate = useNavigate();
  const { date, today } = useRegisterDate();
  const [manual, setManual] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const mine = useLiveQuery(
    async () => (await repos.templates.list()).filter((t) => !t.isSystemPreset).sort((a, b) => a.name.localeCompare(b.name)),
    [],
  );
  const presets = SYSTEM_PRESETS.filter((p) => filter === 'all' || p.category === filter);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-5 p-4 pb-28">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Treino livre</h1>
        <Link to="/livre/novo" className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
          + Novo circuito
        </Link>
      </header>

      <button type="button" onClick={() => setManual(true)} className="rounded-2xl border border-line bg-surface p-4 text-left">
        <span className="block font-semibold">
          {date === today ? 'Já fiz o treino' : `Treino de ${formatDateKey(date, { day: 'numeric', month: 'long' })}`}
        </span>
        <span className="text-sm text-muted">Registrar sem usar o timer ›</span>
      </button>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Meus circuitos</h2>
        {mine?.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
            Monte um circuito com blocos de durações diferentes, ou personalize um dos prontos abaixo.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">{mine?.map((t) => <TemplateCard key={t.id} template={t} />)}</ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Prontos, sem equipamento</h2>
        <div className="mb-3 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={chipClass(filter === f)}>
              {f === 'all' ? 'Todos' : CATEGORY_LABEL[f]}
            </button>
          ))}
        </div>
        <ul className="flex flex-col gap-3">
          {presets.map((t) => (
            <TemplateCard key={t.id} template={t} />
          ))}
        </ul>
      </section>

      {manual && (
        <LogForm date={date} today={today} initialMode="free" onClose={() => setManual(false)} onSaved={() => navigate('/', { replace: true })} />
      )}
    </main>
  );
}
