-- Torre: funções do servidor (RPC).
-- As do jogador e do mestre checam o papel de quem chama. As "aplicar_*" só rodam com a
-- chave de serviço: a Edge Function valida a regra com o pacote torre-rules e chama a função.

create or replace function privado.registrar_evento(
  p_campanha uuid, p_tipo text, p_visibilidade text, p_visivel_para uuid[], p_dados jsonb,
  p_alvo_tabela text default null, p_alvo_id uuid default null,
  p_antes jsonb default null, p_depois jsonb default null, p_combate uuid default null
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare v_id bigint;
begin
  insert into public.eventos (
    campanha_id, combate_id, autor_id, tipo, visibilidade, visivel_para, dados,
    alvo_tabela, alvo_id, antes, depois
  ) values (
    p_campanha, p_combate, (select auth.uid()), p_tipo, p_visibilidade, coalesce(p_visivel_para, '{}'),
    coalesce(p_dados, '{}'::jsonb), p_alvo_tabela, p_alvo_id, p_antes, p_depois
  ) returning id into v_id;
  return v_id;
end
$$;

-- ---------- Campanha ----------
create or replace function public.entrar_na_campanha(p_codigo text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Não autenticado.' using errcode = '28000';
  end if;
  select c.id into v_id from public.campanhas c
  where c.codigo_convite = upper(trim(p_codigo)) and not c.arquivada;
  if v_id is null then
    raise exception 'Código de convite inválido.' using errcode = 'P0002';
  end if;
  insert into public.membros (campanha_id, usuario_id, papel)
  values (v_id, (select auth.uid()), 'jogador')
  on conflict (campanha_id, usuario_id) do nothing;
  return v_id;
end
$$;

create or replace function public.renovar_convite(p_campanha uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_codigo text;
begin
  if not privado.eh_mestre(p_campanha) then
    raise exception 'Apenas o mestre pode renovar o convite.' using errcode = '42501';
  end if;
  v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  update public.campanhas set codigo_convite = v_codigo where id = p_campanha;
  return v_codigo;
end
$$;

-- ---------- Relógio ----------
create or replace function public.visao_relogio(p_campanha uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  r public.relogios;
  v_papel public.papel_campanha := privado.papel_em(p_campanha);
  v_periodo text;
begin
  if v_papel is null then
    raise exception 'Sem acesso a esta campanha.' using errcode = '42501';
  end if;
  select * into r from public.relogios where campanha_id = p_campanha;
  v_periodo := privado.periodo_do_dia(r.relogio_s);
  if v_papel in ('mestre', 'co_mestre')
     or r.visibilidade = 'visivel'
     or (select auth.uid()) = any (r.visivel_para) then
    return jsonb_build_object(
      'exato', jsonb_build_object('relogio_s', r.relogio_s, 's_por_turno', r.s_por_turno, 'modo', r.modo),
      'periodo', v_periodo
    );
  elsif r.visibilidade = 'aproximada' then
    return jsonb_build_object('periodo', v_periodo);
  end if;
  return '{}'::jsonb;
end
$$;

create or replace function public.configurar_relogio(
  p_campanha uuid, p_modo text, p_s_por_turno int, p_visibilidade text, p_visivel_para uuid[] default '{}'
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not privado.eh_mestre(p_campanha) then
    raise exception 'Apenas o mestre controla o tempo.' using errcode = '42501';
  end if;
  update public.relogios
  set modo = p_modo, s_por_turno = p_s_por_turno, visibilidade = p_visibilidade,
      visivel_para = coalesce(p_visivel_para, '{}'), atualizado_em = now()
  where campanha_id = p_campanha;
  perform privado.registrar_evento(p_campanha, 'tempo_config', 'mestre', '{}',
    jsonb_build_object('modo', p_modo, 's_por_turno', p_s_por_turno, 'visibilidade', p_visibilidade));
  -- Se o tempo é visível, os jogadores recebem o aviso de que o ritmo mudou.
  if p_visibilidade = 'visivel' then
    perform privado.registrar_evento(p_campanha, 'tempo_aviso', 'publico', '{}',
      jsonb_build_object('modo', p_modo, 's_por_turno', p_s_por_turno));
  end if;
end
$$;

-- Avança o relógio. O log público respeita a visibilidade: o que é oculto nunca vai para o jogador.
create or replace function public.avancar_relogio(p_campanha uuid, p_segundos bigint, p_motivo text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare r public.relogios;
begin
  if not privado.eh_mestre(p_campanha) then
    raise exception 'Apenas o mestre controla o tempo.' using errcode = '42501';
  end if;
  if p_segundos is null or p_segundos <= 0 then
    raise exception 'O avanço precisa ser positivo.' using errcode = '22023';
  end if;
  update public.relogios
  set relogio_s = relogio_s + p_segundos, atualizado_em = now()
  where campanha_id = p_campanha
  returning * into r;

  perform privado.registrar_evento(p_campanha, 'tempo', 'mestre', '{}',
    jsonb_build_object('delta_s', p_segundos, 'relogio_s', r.relogio_s, 'motivo', p_motivo));
  if r.visibilidade = 'visivel' then
    perform privado.registrar_evento(p_campanha, 'tempo', 'publico', '{}',
      jsonb_build_object('delta_s', p_segundos, 'relogio_s', r.relogio_s, 'motivo', p_motivo));
  elsif r.visibilidade = 'aproximada' then
    perform privado.registrar_evento(p_campanha, 'tempo', 'publico', '{}',
      jsonb_build_object('periodo', privado.periodo_do_dia(r.relogio_s)));
  elsif cardinality(r.visivel_para) > 0 then
    perform privado.registrar_evento(p_campanha, 'tempo', 'selecionados', r.visivel_para,
      jsonb_build_object('delta_s', p_segundos, 'relogio_s', r.relogio_s));
  end if;
  return jsonb_build_object('relogio_s', r.relogio_s);
end
$$;

-- ---------- Ofertas ----------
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

  update public.ofertas
  set estado = case when p_aceitar then 'aceita' else 'recusada' end, respondido_em = now()
  where id = o.id;

  if p_aceitar and o.tipo = 'habilidade' then
    insert into public.personagem_habilidades (personagem_id, biblioteca_id, versao, termos, origem)
    values (
      o.personagem_id,
      nullif(o.conteudo ->> 'biblioteca_id', '')::uuid,
      coalesce((o.conteudo ->> 'versao')::int, 1),
      o.conteudo -> 'termos',
      'oferta:' || o.id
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
  -- Classe, especialização e traço são aplicados pela Edge Function (precisam do motor de regras).

  perform privado.registrar_evento(
    o.campanha_id, 'oferta_respondida', 'selecionados', array[(select auth.uid())],
    jsonb_build_object('oferta', o.id, 'tipo', o.tipo, 'aceita', p_aceitar), 'ofertas', o.id
  );
end
$$;

-- ---------- Objetivos ----------
-- Concluir um objetivo dá pontos de atributo; maior e épico também sobem o nível (+2 pontos de especialização).
create or replace function public.concluir_objetivo(p_objetivo uuid, p_personagem uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  ob public.objetivos;
  pj public.personagens;
  v_pontos int;
begin
  select * into ob from public.objetivos where id = p_objetivo;
  select * into pj from public.personagens where id = p_personagem;
  if ob.id is null or pj.id is null or ob.campanha_id <> pj.campanha_id then
    raise exception 'Objetivo ou personagem inválido.' using errcode = 'P0002';
  end if;
  if not privado.eh_mestre(ob.campanha_id) then
    raise exception 'Apenas o mestre conclui objetivos.' using errcode = '42501';
  end if;
  v_pontos := case ob.tipo when 'menor' then 1 when 'maior' then 3 else 5 end;

  update public.personagens
  set pontos_atributo_pendentes = pontos_atributo_pendentes + v_pontos,
      objetivos_concluidos = objetivos_concluidos + case when ob.tipo = 'menor' then 0 else 1 end,
      nivel = nivel + case when ob.tipo = 'menor' then 0 else 1 end,
      pontos_especializacao = pontos_especializacao + case when ob.tipo = 'menor' then 0 else 2 end
  where id = pj.id;
  update public.objetivos set estado = 'concluido', concluido_em = now() where id = ob.id;

  perform privado.registrar_evento(
    ob.campanha_id, 'objetivo_concluido', 'selecionados', array[pj.dono_id],
    jsonb_build_object('objetivo', ob.id, 'titulo', ob.titulo, 'tipo', ob.tipo, 'pontos_atributo', v_pontos),
    'personagens', pj.id
  );
end
$$;

-- ---------- Desfazer: marca o evento; a Edge Function aplica o inverso a partir de "antes" ----------
create or replace function public.marcar_evento_revertido(p_evento bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare e public.eventos;
begin
  select * into e from public.eventos where id = p_evento for update;
  if e.id is null then
    raise exception 'Evento não encontrado.' using errcode = 'P0002';
  end if;
  if not privado.eh_mestre(e.campanha_id) then
    raise exception 'Apenas o mestre desfaz ações.' using errcode = '42501';
  end if;
  if e.revertido_em is not null then
    raise exception 'Evento já revertido.' using errcode = '22023';
  end if;
  update public.eventos set revertido_em = now(), revertido_por = (select auth.uid()) where id = p_evento;
end
$$;

-- ---------- Funções só do servidor (service_role) ----------
create or replace function public.aplicar_moedas(p_personagem uuid, p_delta int, p_tipo text, p_dados jsonb default '{}')
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_camp uuid;
  v_novo int;
begin
  update public.personagens
  set moedas = moedas + p_delta
  where id = p_personagem and moedas + p_delta >= 0
  returning campanha_id, moedas into v_camp, v_novo;
  if not found then
    raise exception 'Moedas insuficientes ou personagem inexistente.' using errcode = '22023';
  end if;
  insert into public.transacoes (campanha_id, personagem_id, tipo, valor, dados)
  values (v_camp, p_personagem, p_tipo, p_delta, coalesce(p_dados, '{}'::jsonb));
  perform privado.registrar_evento(v_camp, 'moedas', 'mestre', '{}',
    jsonb_build_object('delta', p_delta, 'tipo', p_tipo, 'saldo', v_novo), 'personagens', p_personagem);
  return v_novo;
end
$$;

-- Morte para monstros: renasce com vida e mana no máximo; Desespero e penalidades vêm calculados.
create or replace function public.aplicar_renascimento(
  p_personagem uuid, p_desespero_ganho numeric, p_vida int, p_mana int
) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_camp uuid;
  v_mortes int;
begin
  update public.personagens
  set mortes = mortes + 1,
      desespero = least(100, desespero + greatest(0, p_desespero_ganho)),
      vida_atual = p_vida, mana_atual = p_mana, resto_vida = 0, resto_mana = 0,
      condicoes = '[]'::jsonb
  where id = p_personagem and estado = 'vivo'
  returning campanha_id, mortes into v_camp, v_mortes;
  if not found then
    raise exception 'Personagem inexistente ou em morte verdadeira.' using errcode = '22023';
  end if;
  perform privado.registrar_evento(v_camp, 'renascimento', 'mestre', '{}',
    jsonb_build_object('mortes', v_mortes, 'desespero_ganho', p_desespero_ganho), 'personagens', p_personagem);
  return v_mortes;
end
$$;

-- Morte verdadeira: a ficha passa ao mestre como NPC e o jogador perde o acesso.
create or replace function public.aplicar_morte_verdadeira(p_personagem uuid, p_condicoes jsonb default '[]')
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_camp uuid;
begin
  update public.personagens
  set estado = 'morte_verdadeira', controle = 'mestre', tipo = 'npc',
      condicoes_renascimento = coalesce(p_condicoes, '[]'::jsonb)
  where id = p_personagem
  returning campanha_id into v_camp;
  if v_camp is null then
    raise exception 'Personagem inexistente.' using errcode = 'P0002';
  end if;
  perform privado.registrar_evento(v_camp, 'morte_verdadeira', 'mestre', '{}',
    jsonb_build_object('condicoes', p_condicoes), 'personagens', p_personagem);
end
$$;

-- Renascimento condicional: o mestre devolve a ficha ao jogador quando as condições forem cumpridas.
create or replace function public.restaurar_personagem(p_personagem uuid, p_vida int, p_mana int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare pj public.personagens;
begin
  select * into pj from public.personagens where id = p_personagem;
  if pj.id is null then
    raise exception 'Personagem inexistente.' using errcode = 'P0002';
  end if;
  if not privado.eh_mestre(pj.campanha_id) then
    raise exception 'Apenas o mestre restaura personagens.' using errcode = '42501';
  end if;
  if pj.estado <> 'morte_verdadeira' or pj.dono_id is null then
    raise exception 'O personagem não está em morte verdadeira.' using errcode = '22023';
  end if;
  update public.personagens
  set estado = 'vivo', controle = 'jogador', tipo = 'pj',
      vida_atual = p_vida, mana_atual = p_mana, condicoes_renascimento = '[]'::jsonb
  where id = pj.id;
  perform privado.registrar_evento(pj.campanha_id, 'restauracao', 'selecionados', array[pj.dono_id],
    '{}'::jsonb, 'personagens', pj.id);
end
$$;

-- ---------- Privilégios das funções ----------
revoke all on function
  public.entrar_na_campanha(text), public.renovar_convite(uuid), public.visao_relogio(uuid),
  public.configurar_relogio(uuid, text, int, text, uuid[]), public.avancar_relogio(uuid, bigint, text),
  public.responder_oferta(uuid, boolean), public.concluir_objetivo(uuid, uuid),
  public.marcar_evento_revertido(bigint), public.restaurar_personagem(uuid, int, int),
  public.aplicar_moedas(uuid, int, text, jsonb), public.aplicar_renascimento(uuid, numeric, int, int),
  public.aplicar_morte_verdadeira(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.entrar_na_campanha(text), public.renovar_convite(uuid), public.visao_relogio(uuid),
  public.configurar_relogio(uuid, text, int, text, uuid[]), public.avancar_relogio(uuid, bigint, text),
  public.responder_oferta(uuid, boolean), public.concluir_objetivo(uuid, uuid),
  public.marcar_evento_revertido(bigint), public.restaurar_personagem(uuid, int, int)
to authenticated;

grant execute on function
  public.aplicar_moedas(uuid, int, text, jsonb), public.aplicar_renascimento(uuid, numeric, int, int),
  public.aplicar_morte_verdadeira(uuid, jsonb)
to service_role;

-- registrar_evento é interna: o jogador nunca a chama pela API.
revoke all on function privado.registrar_evento(uuid, text, text, uuid[], jsonb, text, uuid, jsonb, jsonb, uuid)
from public, anon, authenticated;
