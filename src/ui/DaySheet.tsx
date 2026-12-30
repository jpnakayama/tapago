import { DIFFICULTY_LABEL } from '../domain/logs';
import type { CalendarDaySummary, WorkoutLog } from '../domain/schema';
import { formatDateKey } from '../lib/date';
import { MODE_BADGE, MODE_LABEL } from './modes';
import { Sheet } from './Sheet';

interface Props {
  date: string;
  day?: CalendarDaySummary;
  onClose: () => void;
  onAdd: () => void;
  onEdit: (log: WorkoutLog) => void;
}

/** Resumo do dia selecionado no calendário. */
export function DaySheet({ date, day, onClose, onAdd, onEdit }: Props) {
  return (
    <Sheet title={formatDateKey(date, { weekday: 'long', day: 'numeric', month: 'long' })} onClose={onClose}>
      {day ? (
        <>
          <p className="text-sm text-muted">
            {day.logs.length === 1 ? '1 treino' : `${day.logs.length} treinos`} · {day.allMuscleGroups.join(', ')}
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {day.logs.map((log) => (
              <li key={log.id}>
                <button
                  type="button"
                  onClick={() => onEdit(log)}
                  className="w-full rounded-2xl bg-surface-2 p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${MODE_BADGE[log.mode]}`}>
                      {MODE_LABEL[log.mode]}
                    </span>
                    <span className="text-xs text-muted">Editar ›</span>
                  </div>
                  <h3 className="mt-2 font-semibold">{log.title}</h3>
                  <p className="mt-1 text-sm text-muted">
                    {[
                      log.durationMinutes ? `${log.durationMinutes} min` : null,
                      log.strengthSets?.length
                        ? `${log.strengthSets.filter((x) => x.completed).length} séries`
                        : null,
                      log.distanceKm ? `${String(log.distanceKm).replace('.', ',')} km` : null,
                      log.difficulty ? `${DIFFICULTY_LABEL[log.difficulty].toLowerCase()} (${log.difficulty}/5)` : null,
                      log.mode === 'cardio' ? null : [...log.muscleGroups, ...(log.customMuscleLabels ?? [])].join(', '),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {log.notes && <p className="mt-2 text-sm whitespace-pre-wrap">{log.notes}</p>}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted">Nenhum treino registrado neste dia.</p>
      )}

      <button
        type="button"
        onClick={onAdd}
        className="mt-4 w-full rounded-xl bg-accent px-4 py-3 font-semibold text-bg"
      >
        {day ? 'Registrar outro treino' : 'Registrar treino'}
      </button>
    </Sheet>
  );
}
