import { useEffect, useState } from 'react';
import { toDateKey } from '../lib/date';

/** Data de hoje (YYYY-MM-DD), atualizada quando o app volta para a frente depois da meia-noite. */
export function useToday(): string {
  const [today, setToday] = useState(() => toDateKey());
  useEffect(() => {
    const refresh = () => setToday(toDateKey());
    document.addEventListener('visibilitychange', refresh);
    const interval = setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(interval);
    };
  }, []);
  return today;
}
