-- Tabelas de sincronização do app Treinos.
-- Cada linha guarda a entidade inteira em `data` (jsonb), então mudanças no
-- schema do app não exigem migração aqui. Cada conta só enxerga as próprias linhas.

create or replace function public.treinos_touch()
returns trigger
language plpgsql
as $$
begin
  -- Vence a alteração mais recente: um envio atrasado não sobrescreve um mais novo.
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['strength_routines', 'free_templates', 'workout_logs'] loop
    execute format($f$
      create table if not exists public.%1$I (
        user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
        id text not null,
        data jsonb not null,
        updated_at timestamptz not null,
        deleted_at timestamptz,
        server_updated_at timestamptz not null default clock_timestamp(),
        primary key (user_id, id)
      );
      create index if not exists %1$s_pull_idx on public.%1$I (user_id, server_updated_at);
      alter table public.%1$I enable row level security;
      drop policy if exists %1$s_owner on public.%1$I;
      create policy %1$s_owner on public.%1$I
        for all to authenticated
        using (user_id = (select auth.uid()))
        with check (user_id = (select auth.uid()));
      drop trigger if exists %1$s_touch on public.%1$I;
      create trigger %1$s_touch before insert or update on public.%1$I
        for each row execute function public.treinos_touch();
    $f$, t);
  end loop;
end;
$$;
