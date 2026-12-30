import type { WeekDay, WeeklyConsistency } from '../domain/goals';
import type { AnnualGoalSummary, MilestoneProgress } from '../domain/schema';
import { formatDateKey } from '../lib/date';
import { FlameIcon } from './icons';

const shortDate = (key: string) => formatDateKey(key, { day: 'numeric', month: 'short' });
const WEEK_GOAL = 4;
const WEEKDAY_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const remainingText = (m: MilestoneProgress) => (m.remainingDays === 1 ? 'falta 1 dia' : `faltam ${m.remainingDays} dias`);

/** Previsão da meta. Só existe depois de o ano começar e se cair dentro dele. */
function forecast(m: MilestoneProgress, year: number, started: boolean): string | null {
  if (!started || !m.estimatedDate) return null;
  return m.estimatedDate > `${year}-12-31` ? `no ritmo atual não fecha em ${year}` : `previsão ${shortDate(m.estimatedDate)}`;
}

export interface HeroProps {
  goal: AnnualGoalSummary;
  /** false enquanto o ano das metas ainda não começou. */
  started: boolean;
  consistency: WeeklyConsistency;
  monthName: string;
  monthDays: number;
  week: { days: WeekDay[]; workouts: number };
}

const percentText = (c: WeeklyConsistency) => (c.percent === null ? '–' : `${c.percent}%`);
const monthLabel = (days: number, month: string) => `${days === 1 ? 'dia treinado' : 'dias treinados'} em ${month}`;

/** Tema Arena: o total do ano como um placar, meta em dez segmentos e duas métricas. */
export function ArenaHero({ goal, started, consistency, monthName, monthDays }: HeroProps) {
  const next = goal.nextMilestone;
  const filled = next ? Math.floor((next.completedDays / next.target) * 10) : 10;
  const when = next ? forecast(next, goal.year, started) : null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-end gap-3">
        <p className="display text-[9.5rem] leading-[0.78] tabular-nums text-accent">{goal.totalActiveDays}</p>
        <p className="display pb-1 text-xl leading-[1.1] font-medium">
          Dias
          <br />
          treinados
        </p>
      </div>

      <div>
        <div className="display flex items-baseline justify-between gap-3 text-sm font-medium text-muted">
          <span>{next ? `Meta ${next.target}` : 'Todas as metas atingidas'}</span>
          {next && <span>{remainingText(next)}</span>}
        </div>
        <div
          role="progressbar"
          aria-label={next ? `Meta de ${next.target} dias` : 'Metas do ano'}
          aria-valuemin={0}
          aria-valuemax={next?.target ?? 250}
          aria-valuenow={next?.completedDays ?? goal.totalActiveDays}
          className="mt-1.5 grid grid-cols-10 gap-1"
        >
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={`h-3 ${i < filled ? 'bg-accent' : 'bg-surface-2'}`} />
          ))}
        </div>
        {when && <p className="mt-1.5 text-sm text-muted first-letter:uppercase">{when}</p>}
      </div>

      <dl className="grid grid-cols-2 border-y border-line">
        <div className="py-3">
          <dd className="display text-4xl leading-none tabular-nums">{percentText(consistency)}</dd>
          <dt className="mt-1 text-sm text-muted">semanas com 4 treinos ou mais</dt>
        </div>
        <div className="border-l border-line py-3 pl-4">
          <dd className="display text-4xl leading-none tabular-nums">{monthDays}</dd>
          <dt className="mt-1 text-sm text-muted">{monthLabel(monthDays, monthName)}</dt>
        </div>
      </dl>
    </section>
  );
}

/** Tema Rotina: cartão laranja com o ano e a semana atual, e a trilha das cinco metas. */
export function RotinaHero({ goal, started, consistency, monthName, monthDays, week }: HeroProps) {
  const next = goal.nextMilestone;
  const when = next ? forecast(next, goal.year, started) : null;
  const last = goal.milestones.at(-1)?.target ?? 250;
  const trail = Math.min(100, (goal.totalActiveDays / last) * 100);

  return (
    <>
      <section className="rounded-3xl bg-accent p-5 text-bg">
        <div className="flex items-end justify-between gap-3">
          <p>
            <span className="display text-7xl leading-[0.85] tabular-nums">{goal.totalActiveDays}</span>{' '}
            <span className="text-sm">{goal.totalActiveDays === 1 ? 'dia no ano' : 'dias no ano'}</span>
          </p>
          <FlameIcon className="size-9 shrink-0" />
        </div>

        <p className="mt-5 mb-2 text-sm">
          Esta semana ·{' '}
          {week.workouts >= WEEK_GOAL ? `${week.workouts} treinos, meta batida` : `${week.workouts} de ${WEEK_GOAL} treinos`}
        </p>
        <ol className="grid grid-cols-7 gap-2">
          {week.days.map((day, i) => (
            <li
              key={day.date}
              aria-label={`${formatDateKey(day.date, { weekday: 'long' })}: ${day.trained ? 'treinou' : day.future ? 'ainda não chegou' : 'sem treino'}`}
              className={`grid aspect-square place-items-center rounded-full text-sm font-semibold ${
                day.trained ? 'bg-bg text-accent' : `border border-bg/50 ${day.future ? 'opacity-60' : ''}`
              }`}
            >
              {day.trained ? '✓' : WEEKDAY_LETTER[i]}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <div className="flex items-baseline justify-between gap-3 text-sm text-muted">
          <span>{next ? `Próxima meta: ${next.target} dias` : 'Todas as metas atingidas'}</span>
          {next && <span>{remainingText(next)}</span>}
        </div>
        <div className="relative mt-2 h-5" aria-hidden>
          <div className="absolute inset-x-0 top-2 h-1 rounded-full bg-line" />
          <div className="absolute top-2 left-0 h-1 rounded-full bg-accent" style={{ width: `${trail}%` }} />
          {goal.milestones.map((m, i) => (
            <span
              key={m.target}
              className={`absolute top-0.5 size-4 rounded-full border-2 ${m.achieved ? 'border-accent bg-accent' : 'border-line bg-bg'} ${
                i === goal.milestones.length - 1 ? '-translate-x-full' : '-translate-x-1/2'
              }`}
              style={{ left: `${(m.target / last) * 100}%` }}
            />
          ))}
        </div>
        <div className="relative mt-1 h-5 text-xs tabular-nums text-muted">
          {goal.milestones.map((m, i) => (
            <span
              key={m.target}
              className={`absolute ${i === goal.milestones.length - 1 ? '-translate-x-full' : '-translate-x-1/2'} ${m.achieved ? 'text-accent' : ''}`}
              style={{ left: `${(m.target / last) * 100}%` }}
            >
              {m.target}
            </span>
          ))}
        </div>
        {when && <p className="mt-1 text-sm text-muted first-letter:uppercase">{when}</p>}
      </section>

      <p className="text-sm">
        <strong className="font-semibold">{percentText(consistency)}</strong> das semanas com 4+ ·{' '}
        <strong className="font-semibold">{monthDays}</strong> {monthLabel(monthDays, monthName)}
      </p>
    </>
  );
}
