import { useNavigate } from 'react-router-dom';

/** Cabeçalho das telas internas: seta de voltar e título na fonte do tema. */
export function PageHeader({ title, subtitle, backTo }: { title: string; subtitle?: string; backTo?: string }) {
  const navigate = useNavigate();
  return (
    <header className="mb-4">
      <button
        type="button"
        onClick={() => (backTo ? navigate(backTo) : navigate(-1))}
        className="display flex max-w-full items-center gap-2 text-2xl"
      >
        <span aria-hidden>←</span>
        <span className="truncate">{title}</span>
      </button>
      {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
    </header>
  );
}
