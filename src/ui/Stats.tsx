import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState, type ReactNode } from 'react';
import { repos } from '../data/repository';
import { supabase } from '../data/supabase';
import { CARDIO_LABEL } from '../domain/logs';
import type { CardioActivity } from '../domain/schema';
import {
  cardioStats,
  formatPace,
  frequencyStats,
  monthsIn,
  periodFor,
  shiftMonth,
  workoutsPerDay,
  type CardioPoint,
  type CardioStats,
  type MonthRef,
  type Period,
  type PeriodKind,
} from '../domain/stats';
import { daysInMonth, formatDateKey, monthKey, weekdayOfKey } from '../lib/date';
import { setDemo, useDemo, useDemoAllowed } from '../lib/demo';
import { chipClass } from './MusclePicker';
import { MODES, MODE_DOT, MODE_LABEL } from './modes';
import { useToday } from './useToday';

const KINDS: { id: PeriodKind; label: string }[] = [
  { id: 'month', label: 'Mês' },
  { id: 'year', label: 'Ano' },
  { id: 'last12', label: '12 meses' },
];
const WEEKDAY_LETTER = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEKDAY_NAME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const num = (value: number, digits = 1) => value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const shortDate = (key: string) => formatDateKey(key, { day: 'numeric', month: 'short' });

const panel = 'rounded-3xl bg-surface p-4';

function Tile({ value, label, hint }: { value: ReactNode; label: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-surface p-3">
      <dd className="display text-4xl leading-none tabular-nums">{value}</dd>
      <dt className="mt-1.5 text-sm text-muted">{label}</dt>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Um tom só, do claro ao cheio: sem treino, um treino, dois ou mais. */
const heat = (count: number) => (count >= 2 ? 'bg-accent' : count === 1 ? 'bg-accent/45' : 'bg-surface-2');

interface HeatProps {
  period: Period;
  perDay: Map<string, number>;
  today: string;
  picked: string | null;
  onPick: (date: string) => void;
}

/** Mapa de calor: um mês grande com os dias, ou uma grade de meses pequenos para o ano. */
function Heatmap({ period, perDay, today, picked, onPick }: HeatProps) {
  const months = monthsIn(period);
  const single = months.length === 1;

  const month = ({ year, month: m }: MonthRef) => {
    const first = monthKey(year, m, 1);
    const cells = Array.from({ length: daysInMonth(year, m) }, (_, i) => monthKey(year, m, i + 1));
    return (
      <div key={first}>
        {!single && <p className="mb-1 text-xs text-muted first-letter:uppercase">{formatDateKey(first, { month: 'short' })}</p>}
        <div className={`grid grid-cols-7 ${single ? 'gap-1.5' : 'gap-0.5'}`}>
          {single &&
            WEEKDAY_LETTER.map((letter, i) => (
              <span key={i} className="pb-1 text-center text-xs text-muted">
                {letter}
              </span>
            ))}
          {Array.from({ length: weekdayOfKey(first) }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {cells.map((date) => {
            const count = perDay.get(date) ?? 0;
            const out = date > today || date < period.from || date > period.to;
            const label = `${formatDateKey(date, { day: 'numeric', month: 'long' })}: ${count === 0 ? 'sem treino' : plural(count, 'treino', 'treinos')}`;
            return (
              <button
                key={date}
                type="button"
                disabled={out}
                title={label}
                aria-label={label}
                onClick={() => onPick(date)}
                className={`aspect-square text-xs tabular-nums ${single ? 'rounded-lg' : 'rounded-[3px]'} ${
                  out ? 'border border-line/60' : heat(count)
                } ${picked === date ? 'outline-2 outline-offset-1 outline-ink' : ''} ${count >= 2 ? 'text-bg' : 'text-ink'}`}
              >
                {single ? Number(date.slice(8)) : ''}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return <div className={single ? '' : 'grid grid-cols-3 gap-x-4 gap-y-3'}>{months.map(month)}</div>;
}

interface BarsProps {
  /** Rótulo curto embaixo, descrição completa para leitura e toque, e o valor. */
  items: { key: string; short: string; full: string; value: number }[];
  unit: [string, string];
}

/** Barras verticais finas, com o valor escrito em cima de cada uma. */
function Bars({ items, unit }: BarsProps) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="flex h-36 items-end gap-1.5">
      {items.map((item) => (
        <div key={item.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${item.full}: ${plural(item.value, ...unit)}`}>
          <span className="text-xs tabular-nums text-muted">{item.value}</span>
          <span
            role="img"
            aria-label={`${item.full}: ${plural(item.value, ...unit)}`}
            className="w-full max-w-7 rounded-t bg-accent"
            style={{ height: `${Math.max(2, (item.value / max) * 70)}%`, opacity: item.value === 0 ? 0.25 : 1 }}
          />
          <span className="text-xs text-muted">{item.short}</span>
        </div>
      ))}
    </div>
  );
}

/** Velocidade de cada sessão em ordem de data, com a média do período como referência. */
function SpeedChart({ stats, picked, onPick }: { stats: CardioStats; picked: CardioPoint | null; onPick: (p: CardioPoint) => void }) {
  const points = stats.series;
  const W = 320;
  const H = 150;
  const left = 30;
  const right = 8;
  const top = 10;
  const bottom = 22;
  const speeds = points.map((p) => p.speed);
  const lo = Math.floor(Math.min(...speeds) - 0.5);
  const hi = Math.ceil(Math.max(...speeds) + 0.5);
  const x = (i: number) => left + (points.length === 1 ? (W - left - right) / 2 : (i / (points.length - 1)) * (W - left - right));
  const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
  const ticks = [lo, (lo + hi) / 2, hi];
  const avg = stats.avgSpeed ?? 0;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Velocidade por sessão, de ${num(Math.min(...speeds))} a ${num(Math.max(...speeds))} km/h, média ${num(avg)} km/h`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="1" />
          <text x={left - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">
            {num(t)}
          </text>
        </g>
      ))}
      <line x1={left} x2={W - right} y1={y(avg)} y2={y(avg)} stroke="var(--color-muted)" strokeWidth="1.5" strokeDasharray="4 4" />
      <polyline
        fill="none"
        stroke="var(--color-cardio)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points.map((p, i) => `${x(i)},${y(p.speed)}`).join(' ')}
      />
      {points.map((p, i) => {
        const on = picked === p;
        return (
          <g key={`${p.date}-${i}`}>
            {(on || points.length <= 40) && (
              <circle cx={x(i)} cy={y(p.speed)} r={on ? 5 : 3} fill="var(--color-cardio)" stroke="var(--color-surface)" strokeWidth="2" />
            )}
            <circle cx={x(i)} cy={y(p.speed)} r="11" fill="transparent" onClick={() => onPick(p)} style={{ cursor: 'pointer' }}>
              <title>{`${shortDate(p.date)}: ${num(p.speed)} km/h`}</title>
            </circle>
          </g>
        );
      })}
      <text x={left} y={H - 5} fontSize="11" fill="var(--color-muted)">
        {shortDate(points[0].date)}
      </text>
      {points.length > 1 && (
        <text x={W - right} y={H - 5} textAnchor="end" fontSize="11" fill="var(--color-muted)">
          {shortDate(points[points.length - 1].date)}
        </text>
      )}
    </svg>
  );
}

export function Stats({ email }: { email?: string }) {
  const today = useToday();
  const demo = useDemo();
  const demoAllowed = useDemoAllowed(email, supabase !== null);
  const logs = useLiveQuery(() => repos.logs.list(), []);
  const all = useMemo(() => logs ?? [], [logs]);
  const [kind, setKind] = useState<PeriodKind>('year');
  const [anchor, setAnchor] = useState<MonthRef>(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }));
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const [activity, setActivity] = useState<CardioActivity>('run_walk');
  const [pickedRun, setPickedRun] = useState<CardioPoint | null>(null);

  const period = useMemo(() => periodFor(kind, anchor, today), [kind, anchor, today]);
  const freq = useMemo(() => frequencyStats(all, period, today), [all, period, today]);
  const perDay = useMemo(() => workoutsPerDay(all, period, today), [all, period, today]);
  const cardio = useMemo(() => cardioStats(all, activity, period, today), [all, activity, period, today]);

  const move = (delta: number) => {
    setPickedDay(null);
    setPickedRun(null);
    setAnchor(kind === 'year' ? { ...anchor, year: anchor.year + delta } : shiftMonth(anchor, delta));
  };
  const totalModes = MODES.reduce((sum, m) => sum + freq.byMode[m], 0);
  const picked = pickedRun && cardio.series.includes(pickedRun) ? pickedRun : null;
  const trend = cardio.trendPercent;
  const arrow = 'grid size-10 place-items-center rounded-full bg-surface text-lg';

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3">
        <h1 className="display text-2xl">Estatísticas</h1>
        {(demoAllowed || demo) && (
          <button type="button" onClick={() => setDemo(!demo)} className={`btn shrink-0 px-4 py-2 text-sm ${demo ? 'btn-quiet' : 'btn-primary'}`}>
            {demo ? 'Sair da demo' : 'Ver demo 2026'}
          </button>
        )}
      </header>

      <div className="flex gap-1.5" role="group" aria-label="Período">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            aria-pressed={kind === k.id}
            onClick={() => {
              setKind(k.id);
              setPickedDay(null);
              setPickedRun(null);
            }}
            className={chipClass(kind === k.id)}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="display text-xl first-letter:uppercase">{period.label}</h2>
        {kind !== 'last12' && (
          <div className="flex gap-2">
            <button type="button" onClick={() => move(-1)} aria-label="Período anterior" className={arrow}>
              ‹
            </button>
            <button type="button" onClick={() => move(1)} aria-label="Próximo período" className={arrow}>
              ›
            </button>
          </div>
        )}
      </div>

      <h2 className="section-title">Frequência</h2>

      <dl className="grid grid-cols-2 gap-2">
        <Tile value={freq.activeDays} label="dias treinados" hint={`${freq.activeDayPercent}% dos dias do período`} />
        <Tile value={num(freq.perWeek)} label="treinos por semana" hint={plural(freq.workouts, 'treino no total', 'treinos no total')} />
        <Tile value={freq.longestStreak} label="maior sequência" hint="dias seguidos" />
        <Tile value={freq.currentStreak} label="sequência atual" hint="dias seguidos" />
      </dl>

      <section className={panel}>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="display text-lg">Mapa de treinos</h3>
          <p className="flex items-center gap-1 text-xs text-muted">
            menos
            {[0, 1, 2].map((c) => (
              <span key={c} className={`size-3 rounded-[3px] ${heat(c)}`} />
            ))}
            mais
          </p>
        </div>
        <Heatmap period={period} perDay={perDay} today={today} picked={pickedDay} onPick={setPickedDay} />
        <p className="mt-3 text-sm text-muted" aria-live="polite">
          {pickedDay
            ? `${formatDateKey(pickedDay, { weekday: 'long', day: 'numeric', month: 'long' })}: ${
                perDay.get(pickedDay) ? plural(perDay.get(pickedDay)!, 'treino', 'treinos') : 'sem treino'
              }`
            : 'Toque num dia para ver quantos treinos teve.'}
        </p>
      </section>

      <section className={panel}>
        <h3 className="display mb-3 text-lg">Por dia da semana</h3>
        <Bars
          unit={['treino', 'treinos']}
          items={freq.byWeekday.map((value, day) => ({ key: String(day), short: WEEKDAY_LETTER[day], full: WEEKDAY_NAME[day], value }))}
        />
      </section>

      {freq.byMonth.length > 1 && (
        <section className={panel}>
          <h3 className="display mb-3 text-lg">Dias treinados por mês</h3>
          <Bars
            unit={['dia', 'dias']}
            items={freq.byMonth.map(({ month, days }) => {
              const key = monthKey(month.year, month.month, 1);
              return { key, short: formatDateKey(key, { month: 'narrow' }), full: formatDateKey(key, { month: 'long', year: 'numeric' }), value: days };
            })}
          />
        </section>
      )}

      <section className={panel}>
        <h3 className="display mb-3 text-lg">Por modalidade</h3>
        {totalModes === 0 ? (
          <p className="text-sm text-muted">Nenhum treino neste período.</p>
        ) : (
          <>
            <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={MODES.map((m) => `${MODE_LABEL[m]}: ${freq.byMode[m]}`).join(', ')}>
              {MODES.filter((m) => freq.byMode[m] > 0).map((m) => (
                <span key={m} className={MODE_DOT[m]} style={{ width: `${(freq.byMode[m] / totalModes) * 100}%` }} />
              ))}
            </div>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {MODES.map((m) => (
                <li key={m} className="flex items-center gap-2">
                  <span className={`size-2.5 shrink-0 rounded-full ${MODE_DOT[m]}`} />
                  <span className="flex-1">{MODE_LABEL[m]}</span>
                  <span className="tabular-nums">{freq.byMode[m]}</span>
                  <span className="w-10 text-right tabular-nums text-muted">{Math.round((freq.byMode[m] / totalModes) * 100)}%</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <h2 className="section-title mt-2">Desempenho no cardio</h2>

      <div className="flex gap-1.5" role="group" aria-label="Atividade">
        {(['run_walk', 'bike'] as const).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={activity === a}
            onClick={() => {
              setActivity(a);
              setPickedRun(null);
            }}
            className={chipClass(activity === a)}
          >
            {CARDIO_LABEL[a]}
          </button>
        ))}
      </div>

      {cardio.sessions === 0 ? (
        <p className={`${panel} text-sm text-muted`}>Nenhum treino de {CARDIO_LABEL[activity].toLowerCase()} neste período.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2">
            <Tile
              value={cardio.avgSpeed ? num(cardio.avgSpeed) : '–'}
              label="km/h de velocidade média"
              hint={cardio.pace ? `ritmo de ${formatPace(cardio.pace)} por km` : 'informe a distância para calcular'}
            />
            <Tile
              value={trend === null ? '–' : `${trend > 0 ? '+' : ''}${num(trend)}%`}
              label="variação da velocidade"
              hint={trend === null ? 'precisa de 4 sessões com distância' : 'segunda metade das sessões sobre a primeira'}
            />
            <Tile value={num(cardio.totalKm)} label="km no total" hint={cardio.longest ? `maior: ${num(cardio.longest.km)} km` : undefined} />
            <Tile value={cardio.sessions} label={cardio.sessions === 1 ? 'sessão' : 'sessões'} hint={`${num(cardio.totalMinutes / 60)} h no total`} />
          </dl>

          {cardio.series.length > 0 && (
            <section className={panel}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="display text-lg">Velocidade por sessão</h3>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <span className="w-4 border-t-2 border-dashed border-muted" /> média
                </p>
              </div>
              <SpeedChart stats={cardio} picked={picked} onPick={setPickedRun} />
              <p className="mt-2 text-sm text-muted" aria-live="polite">
                {picked
                  ? `${shortDate(picked.date)}: ${num(picked.speed)} km/h · ${num(picked.km)} km em ${picked.minutes} min`
                  : 'Toque num ponto para ver a sessão.'}
              </p>
              <ul className="mt-3 flex flex-col gap-1 border-t border-line pt-3 text-sm">
                {cardio.best && (
                  <li className="flex justify-between gap-3">
                    <span className="text-muted">Mais rápida</span>
                    <span className="tabular-nums">
                      {num(cardio.best.speed)} km/h · {shortDate(cardio.best.date)}
                    </span>
                  </li>
                )}
                {cardio.slowest && cardio.series.length > 1 && (
                  <li className="flex justify-between gap-3">
                    <span className="text-muted">Mais lenta</span>
                    <span className="tabular-nums">
                      {num(cardio.slowest.speed)} km/h · {shortDate(cardio.slowest.date)}
                    </span>
                  </li>
                )}
                {cardio.spread !== null && (
                  <li className="flex justify-between gap-3">
                    <span className="text-muted">Oscilação entre sessões</span>
                    <span className="tabular-nums">± {num(cardio.spread)} km/h</span>
                  </li>
                )}
              </ul>
              {cardio.withoutDistance > 0 && (
                <p className="mt-2 text-xs text-muted">
                  {plural(cardio.withoutDistance, 'sessão sem distância ficou', 'sessões sem distância ficaram')} fora da velocidade.
                </p>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
