-- Torre: melhorias de habilidade, troca de classe e dados da habilidade na ficha.

-- Ofertas de melhoria
alter table public.ofertas drop constraint if exists ofertas_tipo_check;
alter table public.ofertas add constraint ofertas_tipo_check
  check (tipo in ('habilidade', 'classe', 'item', 'especializacao', 'traco', 'upgrade'));

-- A habilidade na ficha guarda o que precisa para ser recalculada, mesmo sem entrada na biblioteca.
alter table public.personagem_habilidades
  add column nome text,
  add column tier int not null default 1 check (tier between 1 and 4),
  add column andar_criacao int not null default 0,
  add column intensidade numeric(3, 2),
  add column recarga_base int;

-- Aceitar oferta pelo cliente só vale para habilidade e item. Classe, melhoria, especialização e traço
-- passam pelas Edge Functions, que validam com o motor de regras.
create or replace function public.responder_oferta(p_oferta uuid, p_aceitar boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare o public.ofertas;
begin
  select * into o from public.ofertas where id = p_oferta for update;
  if not found then
    raise exception 'Oferta não encontrada.' using errcode = 'P0002';
  end if;
  if not privado.dono_do_personagem(o.personagem_id) then
    raise exception 'Esta oferta não é sua.' using errcode = '42501';
  end if;
  if o.estado <> 'pendente' then
    raise exception 'Esta oferta já foi respondida.' using errcode = '22023';
  end if;
  if o.tipo not in ('habilidade', 'item') then
    raise exception 'Este tipo de oferta é respondido por uma função do servidor.' using errcode = '42501';
  end if;

  update public.ofertas
  set estado = case when p_aceitar then 'aceita' else 'recusada' end, respondido_em = now()
  where id = o.id;

  if p_aceitar and o.tipo = 'habilidade' then
    insert into public.personagem_habilidades (
      personagem_id, biblioteca_id, versao, termos, origem, nome, tier, andar_criacao, intensidade, recarga_base
    ) values (
      o.personagem_id,
      nullif(o.conteudo ->> 'biblioteca_id', '')::uuid,
      coalesce((o.conteudo ->> 'versao')::int, 1),
      o.conteudo -> 'termos',
      'oferta:' || o.id,
      o.conteudo ->> 'nome',
      coalesce((o.conteudo ->> 'tier')::int, 1),
      coalesce((o.conteudo ->> 'andar_criacao')::int, 0),
      nullif(o.conteudo ->> 'intensidade', '')::numeric,
      nullif(o.conteudo ->> 'recarga', '')::int
    );
  elsif p_aceitar and o.tipo = 'item' then
    insert into public.itens (campanha_id, personagem_id, biblioteca_id, nome, dados, local)
    values (
      o.campanha_id, o.personagem_id,
      nullif(o.conteudo ->> 'biblioteca_id', '')::uuid,
      coalesce(o.conteudo ->> 'nome', 'Item'),
      coalesce(o.conteudo -> 'dados', '{}'::jsonb),
      'carregado'
    );
  end if;

  perform privado.registrar_evento(
    o.campanha_id, 'oferta_respondida', 'selecionados', array[(select auth.uid())],
    jsonb_build_object('oferta', o.id, 'tipo', o.tipo, 'aceita', p_aceitar), 'ofertas', o.id
  );
end
$$;

-- Aplica a melhoria escolhida e fecha a oferta (só o servidor, depois de validar com o motor de regras).
create or replace function public.aplicar_upgrade(p_oferta uuid, p_habilidade uuid, p_upgrade text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ofertas;
  ph public.personagem_habilidades;
  v_dono uuid;
begin
  select * into o from public.ofertas where id = p_oferta for update;
  if o.id is null or o.tipo <> 'upgrade' or o.estado <> 'pendente' then
    raise exception 'Oferta de melhoria indisponível.' using errcode = '22023';
  end if;
  select * into ph from public.personagem_habilidades where id = p_habilidade for update;
  if ph.id is null or ph.personagem_id <> o.personagem_id then
    raise exception 'Habilidade inválida para esta oferta.' using errcode = '22023';
  end if;
  if ph.nivel - 1 <= jsonb_array_length(ph.upgrades) then
    raise exception 'Não há melhoria disponível neste nível.' using errcode = '22023';
  end if;
  update public.personagem_habilidades set upgrades = upgrades || to_jsonb(p_upgrade) where id = ph.id;
  update public.ofertas set estado = 'aceita', respondido_em = now() where id = o.id;
  select dono_id into v_dono from public.personagens where id = o.personagem_id;
  perform privado.registrar_evento(o.campanha_id, 'melhoria_aplicada', 'selecionados', array[v_dono],
    jsonb_build_object('habilidade', ph.id, 'melhoria', p_upgrade), 'personagem_habilidades', ph.id);
end
$$;

-- Troca de classe aceita pelo jogador.
create or replace function public.aplicar_classe(p_oferta uuid, p_fontes jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ofertas;
  v_dono uuid;
begin
  select * into o from public.ofertas where id = p_oferta for update;
  if o.id is null or o.tipo <> 'classe' or o.estado <> 'pendente' then
    raise exception 'Proposta de classe indisponível.' using errcode = '22023';
  end if;
  update public.personagens set fontes = p_fontes where id = o.personagem_id returning dono_id into v_dono;
  update public.ofertas set estado = 'aceita', respondido_em = now() where id = o.id;
  perform privado.registrar_evento(o.campanha_id, 'classe_trocada', 'publico', '{}',
    jsonb_build_object('personagem', o.personagem_id, 'classe', p_fontes ->> 'classe'), 'personagens', o.personagem_id);
end
$$;

revoke all on function public.responder_oferta(uuid, boolean), public.aplicar_upgrade(uuid, uuid, text), public.aplicar_classe(uuid, jsonb)
from public, anon, authenticated;
grant execute on function public.responder_oferta(uuid, boolean) to authenticated;
grant execute on function public.aplicar_upgrade(uuid, uuid, text), public.aplicar_classe(uuid, jsonb) to service_role;
