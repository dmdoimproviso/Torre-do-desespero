-- Torre: a loja do jogador atualiza quando o mestre muda o estoque, então a biblioteca entra no tempo real.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'biblioteca'
     ) then
    alter publication supabase_realtime add table public.biblioteca;
  end if;
end
$$;
