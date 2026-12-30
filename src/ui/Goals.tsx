import type { WeeklyConsistency } from '../domain/goals';
import type { AnnualGoalSummary, MilestoneProgress } from '../domain/schema';
import { formatDateKey } from '../lib/date';

const shortDate = (key: string) => formatDateKey(key, { day: 'numeric', month: 'short' });

/** Texto ao lado da meta. A previsão só aparece se cair dentro do ano. */
function milestoneStatus(m: MilestoneProgress, year: number, started: boolean): string {
  const remaining = m.remainingDays === 1 ? 'falta 1 dia' : `faltam ${m.remainingDays} dias`;
  if (!started || !m.estimatedDate) return remaining;
  if (m.estimatedDate > `${year}-12-31`) return `${remaining} · no ritmo atual não fecha em ${year}`;
  return `${remaining} · previsão ${shortDate(m.estimatedDate)}`;
}

interface Props {
  goal: AnnualGoalSummary;
  /** false enquanto o ano das metas ainda não começou. */
  started: boolean;
  consistency: WeeklyConsistency;
  monthName: string;
  monthWorkouts: number;
}

/** Cartão de destaque da Início: dias treinados no ano, a meta da vez e duas métricas de apoio. */
export function GoalsHero({ goal, started, consistency, monthName, monthWorkouts }: Props) {
  const next = goal.nextMilestone;
  const percent = next ? Math.round((next.completedDays / next.target) * 100) : 100;

  return (
    <section className="rounded-3xl border border-line bg-surface p-5">
      <p className="text-sm text-muted">Dias treinados</p>
      <p className="mt-1 text-7xl leading-none font-bold tabular-nums text-accent">{goal.totalActiveDays}</p>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold">{next ? `Meta: ${next.target} dias` : 'Todas as metas atingidas'}</span>
          {next && (
            <span className="tabular-nums text-muted">
              {next.completedDays}/{next.target}
            </span>
          )}
        </div>
        <div
          role="progressbar"
          aria-label={next ? `Meta de ${next.target} dias` : 'Metas do ano'}
          aria-valuemin={0}
          aria-valuemax={next?.target ?? 250}
          aria-valuenow={next?.completedDays ?? goal.totalActiveDays}
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2"
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted">
          {next ? milestoneStatus(next, goal.year, started) : 'Parabéns!'}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-surface-2 p-3">
          <dd className="text-2xl font-bold tabular-nums">{consistency.percent === null ? '–' : `${consistency.percent}%`}</dd>
          <dt className="mt-1 text-xs text-muted">das semanas com 4 treinos ou mais</dt>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <dd className="text-2xl font-bold tabular-nums">{monthWorkouts}</dd>
          <dt className="mt-1 text-xs text-muted">
            {monthWorkouts === 1 ? 'treino' : 'treinos'} em {monthName}
          </dt>
        </div>
      </dl>
    </section>
  );
}
