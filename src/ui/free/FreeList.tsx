import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SYSTEM_PRESETS, templateTotalSeconds } from '../../data/presets';
import { repos } from '../../data/repository';
import type { FreeWorkoutTemplate } from '../../domain/schema';
import { formatDateKey } from '../../lib/date';
import { useTheme, type Theme } from '../../lib/theme';
import { LogForm } from '../LogForm';
import { useRegisterDate } from '../register/useRegisterDate';
import { CATEGORY_LABEL } from './format';

type Filter = 'all' | FreeWorkoutTemplate['category'];
const FILTERS: Filter[] = ['all', 'tabata', 'bodyweight_hiit', 'core', 'mobility'];

const minutesOf = (t: FreeWorkoutTemplate) => Math.max(1, Math.round(templateTotalSeconds(t) / 60));
const roundsOf = (t: FreeWorkoutTemplate) => (t.rounds === 1 ? '1 série' : `${t.rounds} séries`);

/** Arena: bloco com os minutos vazados ao fundo e os botões Iniciar e Editar. */
function ArenaCard({ template }: { template: FreeWorkoutTemplate }) {
  const minutes = minutesOf(template);
  return (
    <li className="relative flex min-h-36 flex-col justify-between gap-3 overflow-hidden bg-surface p-4">
      <span aria-hidden className="display pointer-events-none absolute -top-5 right-1 text-[9rem] leading-none text-surface-2">
        {minutes}'
      </span>
      <div className="relative">
        <p className="display text-sm text-free">
          {CATEGORY_LABEL[template.category]} · {minutes} min · {roundsOf(template)}
        </p>
        <h3 className="display text-2xl leading-[1.05]">{template.name}</h3>
      </div>
      <div className="relative flex gap-1.5">
        <Link to={`/livre/${template.id}/timer`} className="display flex-[1.3] bg-accent py-3 text-center text-bg active:opacity-80">
          Iniciar
        </Link>
        <Link to={`/livre/${template.id}/editar`} className="display flex-1 border border-line py-3 text-center active:bg-surface-2">
          {template.isSystemPreset ? 'Personalizar' : 'Editar'}
        </Link>
      </div>
    </li>
  );
}

/** Rotina: cartão largo com selo de tempo e botão de play. */
function RotinaCard({ template }: { template: FreeWorkoutTemplate }) {
  return (
    <li className="flex items-center gap-3 rounded-3xl bg-surface p-4">
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-free/15 text-free">
        <span className="text-center leading-none">
          <span className="display block text-xl">{minutesOf(template)}</span>
          <span className="text-xs">min</span>
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="display block text-lg leading-tight">{template.name}</span>
        <span className="block text-sm text-muted">
          {CATEGORY_LABEL[template.category]} · {roundsOf(template)}
        </span>
        <Link to={`/livre/${template.id}/editar`} className="text-sm text-accent underline">
          {template.isSystemPreset ? 'Personalizar' : 'Editar'}
        </Link>
      </span>
      <Link
        to={`/livre/${template.id}/timer`}
        aria-label={`Iniciar ${template.name}`}
        className="grid size-12 shrink-0 place-items-center rounded-full bg-ink pl-0.5 text-bg active:opacity-70"
      >
        ▶
      </Link>
    </li>
  );
}

const STYLE: Record<Theme, { add: string; chip: (on: boolean) => string; manual: string; card: typeof ArenaCard }> = {
  arena: {
    add: 'display shrink-0 border border-accent px-3 py-2 text-sm text-accent',
    chip: (on) => `display px-3 py-1.5 text-sm ${on ? 'bg-free text-bg' : 'bg-surface text-muted'}`,
    manual: 'border border-dashed border-line',
    card: ArenaCard,
  },
  rotina: {
    add: 'shrink-0 rounded-full bg-ink px-4 py-2 text-sm font-medium text-bg',
    chip: (on) => `rounded-full px-4 py-1.5 text-sm ${on ? 'bg-free text-bg' : 'bg-surface text-muted'}`,
    manual: 'rounded-2xl bg-surface',
    card: RotinaCard,
  },
};

export function FreeList() {
  const style = STYLE[useTheme()];
  const Card = style.card;
  const navigate = useNavigate();
  const { date, today, query } = useRegisterDate();
  const [manual, setManual] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const mine = useLiveQuery(
    async () => (await repos.templates.list()).filter((t) => !t.isSystemPreset).sort((a, b) => a.name.localeCompare(b.name)),
    [],
  );
  const presets = SYSTEM_PRESETS.filter((p) => filter === 'all' || p.category === filter);
  const heading = 'display mb-2 text-sm font-medium text-muted';

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => navigate(`/registrar${query}`)} className="display flex items-center gap-2 text-2xl">
          <span aria-hidden>←</span> Treino livre
        </button>
        <Link to="/livre/novo" className={style.add}>
          + Novo
        </Link>
      </header>

      <button
        type="button"
        onClick={() => setManual(true)}
        className={`flex items-center justify-between gap-3 px-4 py-3 text-left ${style.manual}`}
      >
        <span className="display">{date === today ? 'Já fiz o treino' : `Treino de ${formatDateKey(date, { day: 'numeric', month: 'long' })}`}</span>
        <span className="text-sm text-muted">registrar sem timer →</span>
      </button>

      {mine && mine.length > 0 && (
        <section>
          <h2 className={heading}>Meus circuitos</h2>
          <ul className="flex flex-col gap-3">
            {mine.map((t) => (
              <Card key={t.id} template={t} />
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className={heading}>Prontos, sem equipamento</h2>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={style.chip(filter === f)}>
              {f === 'all' ? 'Todos' : CATEGORY_LABEL[f]}
            </button>
          ))}
        </div>
        <ul className="flex flex-col gap-3">
          {presets.map((t) => (
            <Card key={t.id} template={t} />
          ))}
        </ul>
      </section>

      {manual && (
        <LogForm date={date} today={today} initialMode="free" onClose={() => setManual(false)} onSaved={() => navigate('/', { replace: true })} />
      )}
    </main>
  );
}
