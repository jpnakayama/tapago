import { useNavigate } from 'react-router-dom';

export function PageHeader({ title, subtitle, backTo }: { title: string; subtitle?: string; backTo?: string }) {
  const navigate = useNavigate();
  return (
    <header className="mb-4 flex items-center gap-3">
      <button
        type="button"
        onClick={() => (backTo ? navigate(backTo) : navigate(-1))}
        aria-label="Voltar"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-lg"
      >
        ‹
      </button>
      <div className="min-w-0">
        <h1 className="truncate text-xl font-bold">{title}</h1>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
    </header>
  );
}
