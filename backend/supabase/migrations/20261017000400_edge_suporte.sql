-- Torre: suporte às Edge Functions.
-- Operações que precisam ser atômicas ficam no banco; a regra (cálculo) fica no pacote torre-rules.
-- Todas as funções "aplicar_*" só aceitam a chave de serviço (service_role).

-- ---------- Rolagem inicial de atributos (11#5d4dl1), guardada no servidor ----------
create table public.rolagens_iniciais (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  valores int[] not null check (cardinality(valores) = 11),
  dados jsonb not null default '[]'::jsonb,
  usada boolean not null default false,
  criado_em timestamptz not null default now()
);
create index rolagens_pendentes_idx on public.rolagens_iniciais (campanha_id, usuario_id) where not usada;

alter table public.rolagens_iniciais enable row level security;
revoke all on public.rolagens_iniciais from anon;
revoke insert, update, delete on public.rolagens_iniciais from authenticated;
create policy rolagens_ler on public.rolagens_iniciais for select to authenticated
  using (usuario_id = (select auth.uid()) or privado.eh_mestre(campanha_id));

-- ---------- Versão do combate (controle de concorrência) ----------
alter table public.combates add column rev int not null default 0;

create or replace function public.aplicar_criacao_personagem(p_rolagem uuid, p_personagem jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  r public.rolagens_iniciais;
  v_id uuid;
begin
  select * into r from public.rolagens_iniciais where id = p_rolagem for update;
  if r.id is null then
    raise exception 'Rolagem não encontrada.' using errcode = 'P0002';
  end if;
  if r.usada then
    raise exception 'Esta rolagem já foi usada.' using errcode = '22023';
  end if;
  insert into public.personagens (
    campanha_id, dono_id, nome, idade, historia, altura_m, peso_kg,
    atributos, fontes, vida_atual, mana_atual, andar_atual
  ) values (
    r.campanha_id, r.usuario_id, p_personagem ->> 'nome',
    nullif(p_personagem ->> 'idade', '')::int,
    coalesce(p_personagem ->> 'historia', ''),
    nullif(p_personagem ->> 'altura_m', '')::numeric,
    nullif(p_personagem ->> 'peso_kg', '')::numeric,
    p_personagem -> 'atributos',
    coalesce(p_personagem -> 'fontes', '{}'::jsonb),
    (p_personagem ->> 'vida_atual')::int,
    (p_personagem ->> 'mana_atual')::int,
    coalesce((p_personagem ->> 'andar_atual')::int, 0)
  ) returning id into v_id;
  update public.rolagens_iniciais set usada = true where id = r.id;
  perform privado.registrar_evento(r.campanha_id, 'personagem_criado', 'mestre', '{}',
    jsonb_build_object('personagem', v_id, 'usuario', r.usuario_id), 'personagens', v_id);
  return v_id;
end
$$;

-- ---------- Ação de combate: tudo ou nada, com controle de versão ----------
-- p_resultado: {combate?, participantes?[], segredos?[], personagens?[], eventos?[]}
create or replace function public.aplicar_acao_combate(p_combate uuid, p_rev int, p_resultado jsonb)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  c public.combates;
  v jsonb;
  v_rev int;
begin
  select * into c from public.combates where id = p_combate for update;
  if c.id is null then
    raise exception 'Combate não encontrado.' using errcode = 'P0002';
  end if;
  if c.rev <> p_rev then
    raise exception 'Conflito: o combate mudou, tente de novo.' using errcode = '40001';
  end if;

  if p_resultado -> 'combate' is not null then
    update public.combates set
      rodada = coalesce((p_resultado -> 'combate' ->> 'rodada')::int, rodada),
      turno_atual = coalesce((p_resultado -> 'combate' ->> 'turno_atual')::int, turno_atual),
      estado = coalesce(p_resultado -> 'combate' ->> 'estado', estado),
      encerrado_em = case when p_resultado -> 'combate' ->> 'estado' = 'encerrado' then now() else encerrado_em end
    where id = p_combate;
  end if;

  for v in select value from jsonb_array_elements(coalesce(p_resultado -> 'participantes', '[]'::jsonb)) loop
    update public.combate_participantes cp set
      slots = coalesce(v -> 'slots', cp.slots),
      recargas = coalesce(v -> 'recargas', cp.recargas),
      estado_publico = coalesce(v -> 'estado_publico', cp.estado_publico),
      iniciativa = coalesce((v ->> 'iniciativa')::int, cp.iniciativa),
      ordem = coalesce((v ->> 'ordem')::int, cp.ordem),
      visivel = coalesce((v ->> 'visivel')::boolean, cp.visivel)
    where cp.id = (v ->> 'id')::uuid and cp.combate_id = p_combate;
  end loop;

  for v in select value from jsonb_array_elements(coalesce(p_resultado -> 'segredos', '[]'::jsonb)) loop
    update public.combate_segredos cs set estado_real = v -> 'estado_real'
    where cs.participante_id = (v ->> 'participante_id')::uuid
      and cs.participante_id in (select id from public.combate_participantes where combate_id = p_combate);
  end loop;

  for v in select value from jsonb_array_elements(coalesce(p_resultado -> 'personagens', '[]'::jsonb)) loop
    update public.personagens set
      vida_atual = coalesce((v ->> 'vida_atual')::int, vida_atual),
      mana_atual = coalesce((v ->> 'mana_atual')::int, mana_atual)
    where id = (v ->> 'id')::uuid and campanha_id = c.campanha_id;
  end loop;

  for v in select value from jsonb_array_elements(coalesce(p_resultado -> 'eventos', '[]'::jsonb)) loop
    insert into public.eventos (
      campanha_id, combate_id, autor_id, tipo, visibilidade, visivel_para, dados, antes, depois
    ) values (
      c.campanha_id, p_combate, nullif(v ->> 'autor_id', '')::uuid,
      v ->> 'tipo', coalesce(v ->> 'visibilidade', 'publico'),
      coalesce(array(select jsonb_array_elements_text(v -> 'visivel_para')::uuid), '{}'),
      coalesce(v -> 'dados', '{}'::jsonb), v -> 'antes', v -> 'depois'
    );
  end loop;

  update public.combates set rev = rev + 1 where id = p_combate returning rev into v_rev;
  return v_rev;
end
$$;

-- ---------- Loja: compra e venda atômicas ----------
create or replace function public.aplicar_compra(p_personagem uuid, p_preco int, p_item jsonb)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_camp uuid;
  v_novo int;
begin
  if p_preco is null or p_preco < 0 then
    raise exception 'Preço inválido.' using errcode = '22023';
  end if;
  update public.personagens set moedas = moedas - p_preco
  where id = p_personagem and moedas >= p_preco
  returning campanha_id, moedas into v_camp, v_novo;
  if not found then
    raise exception 'Moedas insuficientes ou personagem inexistente.' using errcode = '22023';
  end if;
  insert into public.itens (campanha_id, personagem_id, biblioteca_id, nome, dados, local, quantidade, peso_kg)
  values (
    v_camp, p_personagem, nullif(p_item ->> 'biblioteca_id', '')::uuid,
    coalesce(p_item ->> 'nome', 'Item'), coalesce(p_item -> 'dados', '{}'::jsonb), 'carregado',
    coalesce((p_item ->> 'quantidade')::int, 1), coalesce((p_item ->> 'peso_kg')::numeric, 0)
  );
  insert into public.transacoes (campanha_id, personagem_id, tipo, valor, dados)
  values (v_camp, p_personagem, 'compra', -p_preco, jsonb_build_object('item', p_item));
  perform privado.registrar_evento(v_camp, 'compra', 'mestre', '{}',
    jsonb_build_object('preco', p_preco, 'item', p_item ->> 'nome', 'saldo', v_novo), 'personagens', p_personagem);
  return v_novo;
end
$$;

create or replace function public.aplicar_venda(p_personagem uuid, p_item uuid, p_valor int)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  it public.itens;
  v_camp uuid;
  v_novo int;
begin
  select * into it from public.itens
  where id = p_item and personagem_id = p_personagem and local in ('carregado', 'guardado') for update;
  if it.id is null then
    raise exception 'Item não encontrado (itens equipados precisam ser desequipados antes).' using errcode = 'P0002';
  end if;
  if it.quantidade > 1 then
    update public.itens set quantidade = quantidade - 1 where id = it.id;
  else
    delete from public.itens where id = it.id;
  end if;
  update public.personagens set moedas = moedas + greatest(0, p_valor)
  where id = p_personagem returning campanha_id, moedas into v_camp, v_novo;
  insert into public.transacoes (campanha_id, personagem_id, tipo, valor, dados)
  values (v_camp, p_personagem, 'venda', greatest(0, p_valor), jsonb_build_object('item', it.nome));
  perform privado.registrar_evento(v_camp, 'venda', 'mestre', '{}',
    jsonb_build_object('valor', p_valor, 'item', it.nome, 'saldo', v_novo), 'personagens', p_personagem);
  return v_novo;
end
$$;

revoke all on function
  public.aplicar_criacao_personagem(uuid, jsonb), public.aplicar_acao_combate(uuid, int, jsonb),
  public.aplicar_compra(uuid, int, jsonb), public.aplicar_venda(uuid, uuid, int)
from public, anon, authenticated;
grant execute on function
  public.aplicar_criacao_personagem(uuid, jsonb), public.aplicar_acao_combate(uuid, int, jsonb),
  public.aplicar_compra(uuid, int, jsonb), public.aplicar_venda(uuid, uuid, int)
to service_role;
