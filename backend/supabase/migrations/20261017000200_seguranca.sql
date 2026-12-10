-- Torre: permissões. RLS em todas as tabelas, privilégios mínimos e a view pública de fichas.
-- Regra geral: o cliente lê o que o papel permite e grava só o que for seguro;
-- toda ação sensível passa por funções do servidor (0300_funcoes) ou pelo service_role.

-- ---------- Privilégios ----------
grant usage on schema privado to authenticated;
revoke all on all functions in schema privado from public, anon;
grant execute on all functions in schema privado to authenticated;

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;

-- ---------- Ativa RLS em tudo ----------
alter table public.perfis enable row level security;
alter table public.campanhas enable row level security;
alter table public.membros enable row level security;
alter table public.relogios enable row level security;
alter table public.biblioteca enable row level security;
alter table public.biblioteca_versoes enable row level security;
alter table public.biblioteca_arestas enable row level security;
alter table public.liberacoes enable row level security;
alter table public.personagens enable row level security;
alter table public.personagem_habilidades enable row level security;
alter table public.itens enable row level security;
alter table public.ofertas enable row level security;
alter table public.objetivos enable row level security;
alter table public.campanha_flags enable row level security;
alter table public.combates enable row level security;
alter table public.combate_participantes enable row level security;
alter table public.combate_segredos enable row level security;
alter table public.eventos enable row level security;
alter table public.transacoes enable row level security;

-- ---------- Perfis ----------
create policy perfis_ler on public.perfis for select to authenticated
  using (id = (select auth.uid()) or privado.compartilha_campanha(id));
create policy perfis_editar on public.perfis for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- Campanhas e membros ----------
-- O dono também lê no INSERT ... RETURNING, antes de o gatilho criar a linha em membros.
create policy campanhas_ler on public.campanhas for select to authenticated
  using (privado.eh_membro(id) or dono_id = (select auth.uid()));
create policy campanhas_criar on public.campanhas for insert to authenticated
  with check (dono_id = (select auth.uid()));
create policy campanhas_editar on public.campanhas for update to authenticated
  using (privado.eh_mestre(id)) with check (privado.eh_mestre(id));
create policy campanhas_excluir on public.campanhas for delete to authenticated
  using (privado.eh_dono(id));

create policy membros_ler on public.membros for select to authenticated
  using (privado.eh_membro(campanha_id));
-- Entrar numa campanha é feito por entrar_na_campanha(); o mestre só ajusta papéis.
create policy membros_papel on public.membros for update to authenticated
  using (privado.eh_mestre(campanha_id))
  with check (
    privado.eh_mestre(campanha_id)
    and (papel <> 'mestre' or privado.eh_dono(campanha_id))
  );
create policy membros_remover on public.membros for delete to authenticated
  using (privado.eh_mestre(campanha_id) or usuario_id = (select auth.uid()));

-- ---------- Relógio (só o mestre; jogadores usam visao_relogio) ----------
create policy relogios_mestre on public.relogios for all to authenticated
  using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

-- ---------- Biblioteca ----------
create policy biblioteca_ler on public.biblioteca for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (
      privado.eh_membro(campanha_id)
      and (
        publico
        or exists (
          select 1 from public.liberacoes l
          where l.biblioteca_id = biblioteca.id and l.usuario_id = (select auth.uid())
        )
      )
    )
  );
create policy biblioteca_escrever on public.biblioteca for all to authenticated
  using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

create policy biblioteca_versoes_mestre on public.biblioteca_versoes for select to authenticated
  using (exists (
    select 1 from public.biblioteca b
    where b.id = biblioteca_id and privado.eh_mestre(b.campanha_id)
  ));

-- Uma aresta é visível quando os dois nós são visíveis (a RLS da biblioteca já filtra).
create policy arestas_ler on public.biblioteca_arestas for select to authenticated
  using (
    exists (select 1 from public.biblioteca b where b.id = de)
    and exists (select 1 from public.biblioteca b where b.id = para)
  );
create policy arestas_escrever on public.biblioteca_arestas for all to authenticated
  using (exists (select 1 from public.biblioteca b where b.id = de and privado.eh_mestre(b.campanha_id)))
  with check (exists (select 1 from public.biblioteca b where b.id = de and privado.eh_mestre(b.campanha_id)));

create policy liberacoes_ler on public.liberacoes for select to authenticated
  using (
    usuario_id = (select auth.uid())
    or exists (select 1 from public.biblioteca b where b.id = biblioteca_id and privado.eh_mestre(b.campanha_id))
  );
create policy liberacoes_escrever on public.liberacoes for all to authenticated
  using (exists (select 1 from public.biblioteca b where b.id = biblioteca_id and privado.eh_mestre(b.campanha_id)))
  with check (exists (select 1 from public.biblioteca b where b.id = biblioteca_id and privado.eh_mestre(b.campanha_id)));

-- ---------- Personagens ----------
-- O jogador enxerga só a própria ficha (enquanto ela estiver sob seu controle).
create policy personagens_ler on public.personagens for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (dono_id = (select auth.uid()) and controle = 'jogador')
  );
-- Criação de fichas de jogador passa pelo servidor (a rolagem 11#5d4dl1 é autoritativa).
create policy personagens_criar on public.personagens for insert to authenticated
  with check (privado.eh_mestre(campanha_id));
create policy personagens_editar on public.personagens for update to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (dono_id = (select auth.uid()) and controle = 'jogador')
  )
  with check (
    privado.eh_mestre(campanha_id)
    or (dono_id = (select auth.uid()) and controle = 'jogador')
  );
create policy personagens_excluir on public.personagens for delete to authenticated
  using (privado.eh_mestre(campanha_id));

-- Visão dos colegas: só o que o mestre liberou ('basica' ou 'completa').
-- A view roda com os direitos do dono e filtra por conta própria (security_barrier).
-- Ela também mostra ao jogador o estado do próprio personagem em morte verdadeira.
create view public.personagens_publicos with (security_barrier = true) as
select
  p.id,
  p.campanha_id,
  p.dono_id,
  p.nome,
  p.tipo,
  p.estado,
  p.controle,
  p.visibilidade_ficha,
  p.fontes,
  p.nivel,
  case when p.visibilidade_ficha = 'completa' or p.dono_id = (select auth.uid()) then p.atributos end as atributos,
  case when p.visibilidade_ficha = 'completa' or p.dono_id = (select auth.uid()) then p.especializacoes end as especializacoes,
  case when p.visibilidade_ficha = 'completa' or p.dono_id = (select auth.uid()) then p.vida_atual end as vida_atual,
  case when p.visibilidade_ficha = 'completa' or p.dono_id = (select auth.uid()) then p.mana_atual end as mana_atual
from public.personagens p
where p.tipo = 'pj'
  and privado.eh_membro(p.campanha_id)
  and (p.visibilidade_ficha <> 'privada' or p.dono_id = (select auth.uid()));
revoke all on public.personagens_publicos from anon;
grant select on public.personagens_publicos to authenticated;

-- ---------- Habilidades do personagem ----------
create policy phab_ler on public.personagem_habilidades for select to authenticated
  using (
    privado.dono_do_personagem(personagem_id)
    or privado.eh_mestre(privado.campanha_do_personagem(personagem_id))
  );
create policy phab_escrever on public.personagem_habilidades for all to authenticated
  using (privado.eh_mestre(privado.campanha_do_personagem(personagem_id)))
  with check (privado.eh_mestre(privado.campanha_do_personagem(personagem_id)));

-- ---------- Itens ----------
create policy itens_ler on public.itens for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (personagem_id is not null and privado.dono_do_personagem(personagem_id))
    or (local = 'espolio' and visivel_jogadores and privado.eh_membro(campanha_id))
  );
create policy itens_criar on public.itens for insert to authenticated
  with check (privado.eh_mestre(campanha_id));
create policy itens_mover on public.itens for update to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (personagem_id is not null and privado.dono_do_personagem(personagem_id))
  )
  with check (
    privado.eh_mestre(campanha_id)
    or (personagem_id is not null and privado.dono_do_personagem(personagem_id))
  );
create policy itens_excluir on public.itens for delete to authenticated
  using (privado.eh_mestre(campanha_id));

-- ---------- Ofertas (o jogador responde por responder_oferta) ----------
create policy ofertas_ler on public.ofertas for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (estado <> 'rascunho' and privado.dono_do_personagem(personagem_id))
  );
create policy ofertas_escrever on public.ofertas for all to authenticated
  using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

-- ---------- Objetivos e flags ----------
create policy objetivos_ler on public.objetivos for select to authenticated
  using (privado.eh_mestre(campanha_id) or (publico and privado.eh_membro(campanha_id)));
create policy objetivos_escrever on public.objetivos for all to authenticated
  using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

create policy flags_mestre on public.campanha_flags for all to authenticated
  using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

-- ---------- Combate ----------
create policy combates_ler on public.combates for select to authenticated
  using (privado.eh_membro(campanha_id));
create policy combates_escrever on public.combates for all to authenticated
  using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

create policy participantes_ler on public.combate_participantes for select to authenticated
  using (
    privado.eh_mestre(privado.campanha_do_combate(combate_id))
    or (visivel and privado.eh_membro(privado.campanha_do_combate(combate_id)))
  );
create policy participantes_escrever on public.combate_participantes for all to authenticated
  using (privado.eh_mestre(privado.campanha_do_combate(combate_id)))
  with check (privado.eh_mestre(privado.campanha_do_combate(combate_id)));

create policy segredos_mestre on public.combate_segredos for all to authenticated
  using (exists (
    select 1 from public.combate_participantes cp
    where cp.id = participante_id and privado.eh_mestre(privado.campanha_do_combate(cp.combate_id))
  ))
  with check (exists (
    select 1 from public.combate_participantes cp
    where cp.id = participante_id and privado.eh_mestre(privado.campanha_do_combate(cp.combate_id))
  ));

-- ---------- Log (imutável: só leitura e inserção) ----------
create policy eventos_ler on public.eventos for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (
      privado.eh_membro(campanha_id)
      and (
        visibilidade = 'publico'
        or (visibilidade = 'selecionados' and (select auth.uid()) = any (visivel_para))
      )
    )
  );
-- O jogador só escreve mensagens de chat; rolagens e ações vêm do servidor.
create policy eventos_inserir on public.eventos for insert to authenticated
  with check (
    privado.eh_mestre(campanha_id)
    or (
      privado.eh_membro(campanha_id)
      and autor_id = (select auth.uid())
      and tipo = 'chat'
      and visibilidade = 'publico'
    )
  );

-- ---------- Transações ----------
create policy transacoes_ler on public.transacoes for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (personagem_id is not null and privado.dono_do_personagem(personagem_id))
  );

-- ---------- Tempo real ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.eventos, public.combates, public.combate_participantes,
      public.ofertas, public.personagens, public.itens, public.personagem_habilidades;
  end if;
end
$$;
