-- Fichas de musculação compartilhadas entre todas as contas do projeto.
-- Leitura: qualquer conta logada vê as fichas de todos.
-- Escrita: cada conta só grava linhas próprias. Quando alguém edita a ficha de outra pessoa,
-- o app grava uma linha própria com o mesmo id e a edição mais recente vence em todos os aparelhos.
-- Circuitos de treino livre e treinos registrados continuam privados.

drop policy if exists strength_routines_owner on public.strength_routines;
drop policy if exists strength_routines_read on public.strength_routines;
drop policy if exists strength_routines_insert on public.strength_routines;
drop policy if exists strength_routines_update on public.strength_routines;
drop policy if exists strength_routines_delete on public.strength_routines;

create policy strength_routines_read on public.strength_routines
  for select to authenticated
  using (true);

create policy strength_routines_insert on public.strength_routines
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy strength_routines_update on public.strength_routines
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy strength_routines_delete on public.strength_routines
  for delete to authenticated
  using (user_id = (select auth.uid()));
