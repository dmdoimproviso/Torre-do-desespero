-- Torre: corrige "infinite recursion detected in policy for relation biblioteca".
-- A política de leitura da biblioteca consultava liberacoes, e a de liberacoes consultava a biblioteca de volta.
-- As consultas cruzadas passam para funções security definer (que não disparam a RLS da outra tabela).

create or replace function privado.liberada_para_mim(p_biblioteca uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.liberacoes l
    where l.biblioteca_id = p_biblioteca and l.usuario_id = (select auth.uid())
  )
$$;

create or replace function privado.mestre_da_biblioteca(p_biblioteca uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.biblioteca b
    where b.id = p_biblioteca and privado.eh_mestre(b.campanha_id)
  )
$$;

revoke all on function privado.liberada_para_mim(uuid), privado.mestre_da_biblioteca(uuid) from public, anon;
grant execute on function privado.liberada_para_mim(uuid), privado.mestre_da_biblioteca(uuid) to authenticated;

drop policy if exists biblioteca_ler on public.biblioteca;
create policy biblioteca_ler on public.biblioteca for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (
      privado.eh_membro(campanha_id)
      and (publico or privado.liberada_para_mim(id))
    )
  );

drop policy if exists biblioteca_versoes_mestre on public.biblioteca_versoes;
create policy biblioteca_versoes_mestre on public.biblioteca_versoes for select to authenticated
  using (privado.mestre_da_biblioteca(biblioteca_id));

drop policy if exists arestas_escrever on public.biblioteca_arestas;
create policy arestas_escrever on public.biblioteca_arestas for all to authenticated
  using (privado.mestre_da_biblioteca(de))
  with check (privado.mestre_da_biblioteca(de));

drop policy if exists liberacoes_ler on public.liberacoes;
create policy liberacoes_ler on public.liberacoes for select to authenticated
  using (usuario_id = (select auth.uid()) or privado.mestre_da_biblioteca(biblioteca_id));

drop policy if exists liberacoes_escrever on public.liberacoes;
create policy liberacoes_escrever on public.liberacoes for all to authenticated
  using (privado.mestre_da_biblioteca(biblioteca_id))
  with check (privado.mestre_da_biblioteca(biblioteca_id));
