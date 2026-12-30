import { keyToUtc } from '../lib/date';

/** Frases curtas que se revezam, uma por dia, embaixo do botão de registrar. */
export const PHRASES = [
  'Ficar monstrão',
  'Bora treinar',
  'Tá pago?',
  'Sem desculpas',
  'Hora do show',
  'Partiu treino',
  'Foco total',
  'Só vai',
  'Mais um dia',
  'Dia de luta',
  'Sem moleza',
  'Vai com tudo',
];

export function phraseOfTheDay(today: string): string {
  const dayNumber = Math.round(keyToUtc(today) / 86_400_000);
  return PHRASES[dayNumber % PHRASES.length];
}
