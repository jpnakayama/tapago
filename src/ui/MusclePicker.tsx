import { useState } from 'react';
import { MUSCLE_GROUPS, type MuscleGroup } from '../domain/schema';

interface Props {
  groups: MuscleGroup[];
  custom: string[];
  onChange: (groups: MuscleGroup[], custom: string[]) => void;
  legend?: string;
  /** false esconde o campo de rótulos livres. */
  allowCustom?: boolean;
}

export const chipClass = (on: boolean) =>
  `rounded-full border px-3 py-2 text-sm ${on ? 'border-accent bg-accent/15 text-ink' : 'border-line text-muted'}`;

export const fieldClass =
  'w-full rounded-xl border border-line bg-bg px-4 py-3 text-ink outline-none focus:border-accent';
export const labelClass = 'flex flex-col gap-1 text-sm text-muted';

/** Seleção de grupos musculares da lista padrão, mais rótulos livres digitados. */
export function MusclePicker({ groups, custom, onChange, legend = 'Grupos musculares', allowCustom = true }: Props) {
  const [input, setInput] = useState('');

  function toggle(group: MuscleGroup) {
    const next = groups.includes(group)
      ? groups.filter((g) => g !== group)
      : MUSCLE_GROUPS.filter((g) => g === group || groups.includes(g));
    onChange(next, custom);
  }

  function add() {
    const value = input.trim();
    if (!value) return;
    if (!custom.some((c) => c.toLowerCase() === value.toLowerCase())) onChange(groups, [...custom, value]);
    setInput('');
  }

  return (
    <fieldset>
      <legend className="mb-2 text-sm text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {MUSCLE_GROUPS.map((g) => (
          <button key={g} type="button" aria-pressed={groups.includes(g)} onClick={() => toggle(g)} className={chipClass(groups.includes(g))}>
            {g}
          </button>
        ))}
        {custom.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Remover ${c}`}
            onClick={() => onChange(groups, custom.filter((x) => x !== c))}
            className={chipClass(true)}
          >
            {c} ✕
          </button>
        ))}
      </div>
      {allowCustom && (
        <div className="mt-2 flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onBlur={add}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            placeholder="Outro grupo (ex.: Antebraço)"
            aria-label="Outro grupo muscular"
            className={fieldClass}
          />
          <button type="button" onClick={add} className="shrink-0 rounded-xl bg-surface-2 px-4 text-sm">
            Adicionar
          </button>
        </div>
      )}
    </fieldset>
  );
}
