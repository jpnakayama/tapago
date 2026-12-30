import { useEffect, useState } from 'react';
import { toDateKey } from '../lib/date';
import { DEMO_TODAY, useDemo } from '../lib/demo';

/** Data de hoje (YYYY-MM-DD), atualizada quando o app volta para a frente depois da meia-noite. */
export function useToday(): string {
  const demo = useDemo();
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
  // Na demonstração o app se comporta como se fosse o último dia do ano fictício.
  return demo ? DEMO_TODAY : today;
}
