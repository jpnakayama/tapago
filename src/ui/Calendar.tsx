import type { CalendarDaySummary } from '../domain/schema';
import { daysInMonth, formatDateKey, monthKey, weekdayOfKey } from '../lib/date';
import { useTheme } from '../lib/theme';
import { MODES, MODE_DOT, MODE_LABEL } from './modes';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

interface Props {
  year: number;
  /** 0 a 11 */
  month: number;
  today: string;
  days: Map<string, CalendarDaySummary>;
  onChangeMonth: (delta: number) => void;
  onGoToday: () => void;
  onSelect: (date: string) => void;
}

/** Aparência do dia em cada tema: quadrados cheios na Arena, blocos escuros arredondados na Rotina. */
const CELL = {
  arena: {
    trained: 'bg-accent font-semibold text-bg',
    idle: 'bg-surface text-muted',
    today: 'outline-2 -outline-offset-2 outline-ink',
    dotRing: 'ring-1 ring-bg',
  },
  rotina: {
    trained: 'rounded-lg bg-ink font-semibold text-bg',
    idle: 'rounded-lg text-ink',
    today: 'ring-2 ring-accent ring-inset',
    dotRing: '',
  },
} as const;

export function Calendar({ year, month, today, days, onChangeMonth, onGoToday, onSelect }: Props) {
  const cell = CELL[useTheme()];
  const first = monthKey(year, month, 1);
  const blanks = weekdayOfKey(first);
  const total = daysInMonth(year, month);
  const trainedInMonth = Array.from({ length: total }, (_, i) => monthKey(year, month, i + 1)).filter((k) =>
    days.has(k),
  ).length;
  const isCurrentMonth = today.startsWith(first.slice(0, 7));
  const nav = 'grid size-10 place-items-center rounded-full bg-surface-2 text-lg';

  return (
    <section>
      <header className="flex items-center justify-between gap-2">
        <div>
          <h2 className="display text-xl first-letter:uppercase">{formatDateKey(first, { month: 'long', year: 'numeric' })}</h2>
          <p className="text-xs text-muted">
            {trainedInMonth === 0
              ? 'nenhum dia treinado'
              : `${trainedInMonth} ${trainedInMonth === 1 ? 'dia treinado' : 'dias treinados'}`}
            {!isCurrentMonth && (
              <>
                {' · '}
                <button type="button" onClick={onGoToday} className="text-accent underline">
                  ir para hoje
                </button>
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => onChangeMonth(-1)} aria-label="Mês anterior" className={nav}>
            ‹
          </button>
          <button type="button" onClick={() => onChangeMonth(1)} aria-label="Próximo mês" className={nav}>
            ›
          </button>
        </div>
      </header>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="py-1 text-xs text-muted">
            {w}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const key = monthKey(year, month, i + 1);
          const day = days.get(key);
          const future = key > today;
          const label = [
            formatDateKey(key, { day: 'numeric', month: 'long' }),
            day ? day.modes.map((m) => MODE_LABEL[m]).join(' e ') : 'sem treino',
          ].join(', ');
          return (
            <button
              key={key}
              type="button"
              disabled={future}
              onClick={() => onSelect(key)}
              aria-label={label}
              className={[
                'flex aspect-square flex-col items-center justify-center gap-1 text-sm tabular-nums',
                day ? cell.trained : cell.idle,
                key === today ? cell.today : '',
                future ? 'opacity-35' : 'active:opacity-70',
              ].join(' ')}
            >
              {i + 1}
              <span className="flex h-1.5 gap-0.5">
                {day?.modes.map((m) => <span key={m} className={`size-1.5 rounded-full ${MODE_DOT[m]} ${cell.dotRing}`} />)}
              </span>
            </button>
          );
        })}
      </div>

      <footer className="mt-3 flex justify-center gap-4 text-xs text-muted">
        {MODES.map((m) => (
          <span key={m} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${MODE_DOT[m]}`} />
            {MODE_LABEL[m]}
          </span>
        ))}
      </footer>
    </section>
  );
}
