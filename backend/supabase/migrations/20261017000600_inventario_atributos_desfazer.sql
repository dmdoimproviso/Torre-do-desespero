-- Torre: ficha em duas etapas (criar e distribuir atributos), modificadores, inventário validado
-- pelo servidor e auditoria das mudanças da ficha e dos itens (base do "desfazer").

-- ---------- Ficha ----------
alter table public.personagens
  add column atributos_confirmados boolean not null default false,
  add column modificadores jsonb not null default '[]'::jsonb;   -- buffs, debuffs e regras do mestre

alter table public.rolagens_iniciais
  add column personagem_id uuid references public.personagens (id) on delete cascade,
  add column rascunho jsonb not null default '{}'::jsonb;        -- distribuição parcial: {"FOR": posição do valor, ...}

alter table public.biblioteca drop constraint if exists biblioteca_tipo_check;
alter table public.biblioteca add constraint biblioteca_tipo_check check (tipo in (
  'termo', 'habilidade', 'classe', 'raca', 'nucleo', 'item', 'material', 'bioma',
  'criatura', 'masmorra', 'andar', 'loja', 'predefinicao', 'marca_morte', 'objetivo_modelo', 'modificador'
));

-- A criação em duas etapas substitui a função da migração 0400.
drop function if exists public.aplicar_criacao_personagem(uuid, jsonb);

-- Etapa 1: cria a ficha (sem atributos) e guarda a rolagem dos 11 valores, tudo de uma vez.
create or replace function public.aplicar_criacao_ficha(
  p_campanha uuid, p_usuario uuid, p_ficha jsonb, p_valores int[], p_dados jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pj uuid;
  v_rol uuid;
begin
  insert into public.personagens (
    campanha_id, dono_id, nome, idade, historia, altura_m, peso_kg, fontes, atributos, vida_atual, mana_atual, andar_atual
  ) values (
    p_campanha, p_usuario, p_ficha ->> 'nome',
    nullif(p_ficha ->> 'idade', '')::int, coalesce(p_ficha ->> 'historia', ''),
    nullif(p_ficha ->> 'altura_m', '')::numeric, nullif(p_ficha ->> 'peso_kg', '')::numeric,
    coalesce(p_ficha -> 'fontes', '{}'::jsonb), '{}'::jsonb, 0, 0,
    coalesce((p_ficha ->> 'andar_atual')::int, 0)
  ) returning id into v_pj;
  insert into public.rolagens_iniciais (campanha_id, usuario_id, personagem_id, valores, dados)
  values (p_campanha, p_usuario, v_pj, p_valores, coalesce(p_dados, '[]'::jsonb))
  returning id into v_rol;
  perform privado.registrar_evento(p_campanha, 'ficha_criada', 'mestre', '{}',
    jsonb_build_object('personagem', v_pj, 'usuario', p_usuario), 'personagens', v_pj);
  return jsonb_build_object('personagem_id', v_pj, 'rolagem_id', v_rol);
end
$$;

-- Etapa 2: o jogador confirma a distribuição; os atributos ficam travados para ele.
create or replace function public.aplicar_confirmacao_atributos(p_rolagem uuid, p_atributos jsonb, p_vida int, p_mana int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare r public.rolagens_iniciais;
begin
  select * into r from public.rolagens_iniciais where id = p_rolagem for update;
  if r.id is null then
    raise exception 'Rolagem não encontrada.' using errcode = 'P0002';
  end if;
  if r.usada then
    raise exception 'Os atributos desta ficha já foram confirmados.' using errcode = '22023';
  end if;
  update public.personagens
  set atributos = p_atributos, vida_atual = p_vida, mana_atual = p_mana, atributos_confirmados = true
  where id = r.personagem_id and not atributos_confirmados;
  if not found then
    raise exception 'Ficha inexistente ou já confirmada.' using errcode = '22023';
  end if;
  update public.rolagens_iniciais set usada = true where id = r.id;
end
$$;

revoke all on function public.aplicar_criacao_ficha(uuid, uuid, jsonb, int[], jsonb), public.aplicar_confirmacao_atributos(uuid, jsonb, int, int)
from public, anon, authenticated;
grant execute on function public.aplicar_criacao_ficha(uuid, uuid, jsonb, int[], jsonb), public.aplicar_confirmacao_atributos(uuid, jsonb, int, int)
to service_role;

-- ---------- Inventário: só o servidor move itens (peso, slots e mãos são validados lá) ----------
drop policy if exists itens_mover on public.itens;
create policy itens_mover on public.itens for update to authenticated
  using (privado.eh_mestre(campanha_id)) with check (privado.eh_mestre(campanha_id));

-- ---------- Auditoria: cada mudança da ficha e dos itens vira um evento com "antes" e "depois" ----------
create or replace function privado.auditar_personagem()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_campos text[] := array[
    'nome', 'idade', 'altura_m', 'peso_kg', 'atributos', 'especializacoes', 'fontes', 'nivel', 'objetivos_concluidos',
    'pontos_atributo_pendentes', 'pontos_especializacao', 'moedas', 'desespero', 'mortes', 'flags', 'tracos',
    'modificadores', 'estado', 'controle', 'tipo', 'andar_atual', 'atributos_confirmados', 'visibilidade_ficha',
    'nomeado', 'condicoes_renascimento'
  ];
  k text;
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  a jsonb := '{}'::jsonb;
  d jsonb := '{}'::jsonb;
begin
  foreach k in array v_campos loop
    if o -> k is distinct from n -> k then
      a := a || jsonb_build_object(k, o -> k);
      d := d || jsonb_build_object(k, n -> k);
    end if;
  end loop;
  if a <> '{}'::jsonb and exists (select 1 from public.campanhas c where c.id = new.campanha_id) then
    insert into public.eventos (campanha_id, autor_id, tipo, visibilidade, dados, alvo_tabela, alvo_id, antes, depois)
    values (
      new.campanha_id, (select auth.uid()), 'ficha_alterada', 'mestre',
      jsonb_build_object('personagem', new.id, 'campos', (select jsonb_agg(key) from jsonb_object_keys(d) as key)),
      'personagens', new.id, a, d
    );
  end if;
  return new;
end
$$;

create trigger c_auditar_personagem after update on public.personagens
for each row execute function privado.auditar_personagem();

create or replace function privado.auditar_item()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_camp uuid;
  v_pj uuid;
  v_id uuid;
  v_antes jsonb;
  v_depois jsonb;
begin
  if tg_op = 'DELETE' then
    v_camp := old.campanha_id; v_pj := old.personagem_id; v_id := old.id;
    v_antes := to_jsonb(old); v_depois := null;
  elsif tg_op = 'INSERT' then
    v_camp := new.campanha_id; v_pj := new.personagem_id; v_id := new.id;
    v_antes := null; v_depois := to_jsonb(new);
  else
    v_camp := new.campanha_id; v_pj := coalesce(new.personagem_id, old.personagem_id); v_id := new.id;
    v_antes := to_jsonb(old); v_depois := to_jsonb(new);
    if v_antes is not distinct from v_depois then
      return new;
    end if;
  end if;
  -- Na exclusão em cascata da campanha, não há mais campanha para registrar o evento.
  if exists (select 1 from public.campanhas c where c.id = v_camp) then
    insert into public.eventos (campanha_id, autor_id, tipo, visibilidade, dados, alvo_tabela, alvo_id, antes, depois)
    values (
      v_camp, (select auth.uid()), 'item_alterado', 'mestre',
      jsonb_build_object('personagem', v_pj, 'item', v_id, 'operacao', lower(tg_op)),
      'itens', v_id, v_antes, v_depois
    );
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;

create trigger c_auditar_item after insert or update or delete on public.itens
for each row execute function privado.auditar_item();
