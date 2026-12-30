import { useSearchParams } from 'react-router-dom';
import { useToday } from '../useToday';

/** Data do registro: vem de `?data=YYYY-MM-DD` (dia escolhido no calendário) ou é hoje. Nunca no futuro. */
export function useRegisterDate(): { date: string; today: string; query: string } {
  const today = useToday();
  const [params] = useSearchParams();
  const requested = params.get('data');
  const valid = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested <= today;
  const date = valid ? requested : today;
  return { date, today, query: date === today ? '' : `?data=${date}` };
}
