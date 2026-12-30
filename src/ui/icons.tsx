/** Ícones do app, desenhados na cor do texto (`currentColor`). */
type Props = { className?: string };

export function DumbbellIcon({ className = 'size-8' }: Props) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className} fill="currentColor">
      <rect x="2" y="12" width="3.5" height="8" rx="1.2" />
      <rect x="6.5" y="8" width="4.5" height="16" rx="1.5" />
      <rect x="11" y="14.25" width="10" height="3.5" />
      <rect x="21" y="8" width="4.5" height="16" rx="1.5" />
      <rect x="26.5" y="12" width="3.5" height="8" rx="1.2" />
    </svg>
  );
}

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function StopwatchIcon({ className = 'size-8' }: Props) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className} {...stroke}>
      <circle cx="16" cy="18.5" r="9.5" />
      <path d="M16 18.5v-5M13 4.5h6M16 4.5V9M24 9.5l1.8-1.8" />
    </svg>
  );
}

export function HeartbeatIcon({ className = 'size-8' }: Props) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className} {...stroke}>
      <path d="M16 27S4.5 20 4.5 12.2A6.2 6.2 0 0 1 16 9a6.2 6.2 0 0 1 11.5 3.2C27.5 20 16 27 16 27Z" />
      <path d="M8.5 16h4l2-3.5 3 6 2-2.5h4" />
    </svg>
  );
}
