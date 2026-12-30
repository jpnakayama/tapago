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

export function FlameIcon({ className = 'size-8' }: Props) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className} {...stroke}>
      <path d="M16 28c-5 0-8.5-3.6-8.5-8.2 0-3.300 1.800-5.600 3.700-7.800.4 2 1.500 3.200 2.800 3.800C13.200 11.500 15 7 19 4c-.3 3.500 1.300 5.600 3 7.800 1.500 2 2.500 4.200 2.500 7.200 0 5-3.500 9-8.500 9Z" />
    </svg>
  );
}

export function UserIcon({ className = 'size-6' }: Props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.600-6 8-6s8 2 8 6" />
    </svg>
  );
}

const tab = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function HomeIcon({ className = 'size-6' }: Props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} {...tab}>
      <path d="M4 11.5 12 4l8 7.500V20h-5v-5h-6v5H4Z" />
    </svg>
  );
}

export function ChartIcon({ className = 'size-6' }: Props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} {...tab}>
      <path d="M5 20v-6M12 20V5M19 20v-9" />
    </svg>
  );
}

export function ListIcon({ className = 'size-6' }: Props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} {...tab}>
      <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  );
}

export function GearIcon({ className = 'size-6' }: Props) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} {...tab}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800" />
    </svg>
  );
}
