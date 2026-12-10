-- Torre: esquema base (tabelas, funções auxiliares e gatilhos).
-- Convenções: nomes em português sem acento; conteúdo autoral e flexível em JSONB;
-- todo estado sensível é gravado só por funções do servidor (ver 0300_funcoes).

create schema if not exists privado;

create type public.papel_campanha as enum ('mestre', 'co_mestre', 'jogador', 'observador');

-- ---------- Contas e campanhas ----------
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome_exibicao text not null default 'Jogador',
  preferencias jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

create table public.campanhas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 120),
  descricao text not null default '',
  dono_id uuid not null references public.perfis (id),
  codigo_convite text not null unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  configuracao jsonb not null default '{}'::jsonb,   -- sobrescritas das tabelas de regras e campos da ficha
  andar_atual int not null default 0 check (andar_atual >= 0),
  andares_concluidos int[] not null default '{}',
  arquivada boolean not null default false,
  criado_em timestamptz not null default now()
);

create table public.membros (
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  papel public.papel_campanha not null default 'jogador',
  entrou_em timestamptz not null default now(),
  primary key (campanha_id, usuario_id)
);
create index membros_usuario_idx on public.membros (usuario_id);

-- Relógio da campanha (8.10). Só o mestre lê a tabela; os jogadores usam visao_relogio().
create table public.relogios (
  campanha_id uuid primary key references public.campanhas (id) on delete cascade,
  relogio_s bigint not null default 0 check (relogio_s >= 0),
  modo text not null default 'exploracao',
  s_por_turno int not null default 600 check (s_por_turno > 0),
  visibilidade text not null default 'visivel' check (visibilidade in ('visivel', 'aproximada', 'oculta')),
  visivel_para uuid[] not null default '{}',
  amanhecer_h int not null default 6 check (amanhecer_h between 0 and 23),
  atualizado_em timestamptz not null default now()
);

-- ---------- Biblioteca do mestre (conteúdo autoral) ----------
create table public.biblioteca (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  tipo text not null check (tipo in (
    'termo', 'habilidade', 'classe', 'raca', 'nucleo', 'item', 'material', 'bioma',
    'criatura', 'masmorra', 'andar', 'loja', 'predefinicao', 'marca_morte', 'objetivo_modelo'
  )),
  chave text not null,
  nome text not null,
  dados jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  versao int not null default 1,
  publico boolean not null default false,        -- visível a todos os membros
  criado_por uuid references public.perfis (id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (campanha_id, tipo, chave)
);
create index biblioteca_tipo_idx on public.biblioteca (campanha_id, tipo);
create index biblioteca_tags_idx on public.biblioteca using gin (tags);

create table public.biblioteca_versoes (
  id bigint generated always as identity primary key,
  biblioteca_id uuid not null references public.biblioteca (id) on delete cascade,
  versao int not null,
  nome text not null,
  dados jsonb not null,
  criado_em timestamptz not null default now(),
  unique (biblioteca_id, versao)
);

-- Grafo de conteúdo: classes com vários pais (DAG), pré-requisitos de nós,
-- criatura que habita bioma, material que ocorre em bioma ou masmorra.
create table public.biblioteca_arestas (
  de uuid not null references public.biblioteca (id) on delete cascade,
  para uuid not null references public.biblioteca (id) on delete cascade,
  tipo text not null check (tipo in ('pai', 'pre_requisito', 'concede', 'habita', 'ocorre_em')),
  dados jsonb not null default '{}'::jsonb,       -- ex.: {"peso": 30, "afinidade": 0.6}
  primary key (de, para, tipo),
  check (de <> para)
);
create index biblioteca_arestas_para_idx on public.biblioteca_arestas (para);

-- Liberação individual de um item da biblioteca a um jogador.
create table public.liberacoes (
  biblioteca_id uuid not null references public.biblioteca (id) on delete cascade,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (biblioteca_id, usuario_id)
);

-- ---------- Personagens, habilidades e itens ----------
create table public.personagens (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  dono_id uuid references public.perfis (id),
  tipo text not null default 'pj' check (tipo in ('pj', 'npc')),
  controle text not null default 'jogador' check (controle in ('jogador', 'mestre')),
  estado text not null default 'vivo' check (estado in ('vivo', 'morte_verdadeira')),
  visibilidade_ficha text not null default 'privada' check (visibilidade_ficha in ('privada', 'basica', 'completa')),
  nomeado boolean not null default false,          -- NPC nomeado: sua morte causa morte verdadeira
  -- campos livres (o jogador edita)
  nome text not null,
  idade int,
  historia text not null default '',
  anotacoes text not null default '',
  campos_livres jsonb not null default '{}'::jsonb,
  -- campos controlados (só mestre ou servidor)
  altura_m numeric(4, 2),
  peso_kg numeric(6, 1),
  atributos jsonb not null default '{}'::jsonb,    -- FOR RES FUR AGI MAN SOB VON CAR INT CON PER
  especializacoes jsonb not null default '[]'::jsonb,
  fontes jsonb not null default '{}'::jsonb,       -- {classe, raca, nucleos[]}
  nivel int not null default 1 check (nivel >= 1),
  objetivos_concluidos int not null default 0,
  pontos_atributo_pendentes int not null default 0,
  pontos_especializacao int not null default 6,
  vida_atual int not null default 0,
  mana_atual int not null default 0,
  resto_vida numeric(6, 3) not null default 0,
  resto_mana numeric(6, 3) not null default 0,
  moedas int not null default 100 check (moedas >= 0),
  desespero numeric(5, 2) not null default 0 check (desespero between 0 and 100),
  mortes int not null default 0 check (mortes >= 0),
  flags text[] not null default '{}',
  tracos jsonb not null default '[]'::jsonb,
  condicoes jsonb not null default '[]'::jsonb,
  condicoes_renascimento jsonb not null default '[]'::jsonb,
  andar_atual int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (controle = 'mestre' or dono_id is not null)
);
create index personagens_campanha_idx on public.personagens (campanha_id);
create index personagens_dono_idx on public.personagens (dono_id);

create table public.personagem_habilidades (
  id uuid primary key default gen_random_uuid(),
  personagem_id uuid not null references public.personagens (id) on delete cascade,
  biblioteca_id uuid references public.biblioteca (id) on delete set null,
  versao int not null default 1,
  termos jsonb,                                    -- cópia dos termos, se criada direto
  nivel int not null default 1 check (nivel between 1 and 5),
  marcas int not null default 0 check (marcas >= 0),
  marcas_estudo_nivel int not null default 0 check (marcas_estudo_nivel >= 0),
  upgrades jsonb not null default '[]'::jsonb,
  recarga_atual int not null default 0 check (recarga_atual >= 0),
  bloqueada boolean not null default false,
  bloqueio_ate text,                               -- objetivo, ritual ou treino que desbloqueia
  origem text,
  criado_em timestamptz not null default now()
);
create index personagem_habilidades_idx on public.personagem_habilidades (personagem_id);

create table public.itens (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  personagem_id uuid references public.personagens (id) on delete set null,
  biblioteca_id uuid references public.biblioteca (id) on delete set null,
  nome text not null,
  dados jsonb not null default '{}'::jsonb,        -- rank, qualidade, nível, melhorias, raridade...
  local text not null default 'carregado' check (local in ('carregado', 'guardado', 'equipado', 'espolio', 'loja')),
  slot text,
  quantidade int not null default 1 check (quantidade > 0),
  peso_kg numeric(7, 2) not null default 0,
  visivel_jogadores boolean not null default false, -- espólio no chão que os jogadores já podem ver
  origem_morte_de uuid references public.personagens (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index itens_personagem_idx on public.itens (personagem_id);
create index itens_campanha_idx on public.itens (campanha_id);

-- ---------- Ofertas, objetivos e flags ----------
create table public.ofertas (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  personagem_id uuid not null references public.personagens (id) on delete cascade,
  tipo text not null check (tipo in ('habilidade', 'classe', 'item', 'especializacao', 'traco')),
  conteudo jsonb not null default '{}'::jsonb,
  gatilho_narrativo text not null default '',
  estado text not null default 'rascunho' check (estado in ('rascunho', 'pendente', 'aceita', 'recusada', 'expirada')),
  criado_por uuid references public.perfis (id),
  criado_em timestamptz not null default now(),
  respondido_em timestamptz
);
create index ofertas_personagem_idx on public.ofertas (personagem_id, estado);

create table public.objetivos (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  titulo text not null,
  descricao text not null default '',
  tipo text not null check (tipo in ('menor', 'maior', 'epico')),
  tags text[] not null default '{}',               -- sugerem atributos relacionados
  publico boolean not null default false,
  estado text not null default 'aberto' check (estado in ('aberto', 'concluido', 'cancelado')),
  concluido_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.campanha_flags (
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  chave text not null,
  valor jsonb not null default 'true'::jsonb,
  criado_em timestamptz not null default now(),
  primary key (campanha_id, chave)
);

-- ---------- Combate ----------
create table public.combates (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  andar int not null default 0,
  rodada int not null default 1,
  estado text not null default 'preparando' check (estado in ('preparando', 'ativo', 'encerrado')),
  turno_atual int not null default 0,
  criado_em timestamptz not null default now(),
  encerrado_em timestamptz
);

create table public.combate_participantes (
  id uuid primary key default gen_random_uuid(),
  combate_id uuid not null references public.combates (id) on delete cascade,
  personagem_id uuid references public.personagens (id) on delete set null,
  criatura_id uuid references public.biblioteca (id) on delete set null,
  nome text not null,
  tipo text not null check (tipo in ('pj', 'npc', 'monstro')),
  iniciativa int not null default 0,
  per int not null default 0,
  ordem int not null default 0,
  visivel boolean not null default true,
  estado_publico jsonb not null default '{}'::jsonb,   -- o que os jogadores veem (ex.: vida em faixas)
  slots jsonb not null default '{"acao": true, "movimento": true, "reacao": true}'::jsonb,
  recargas jsonb not null default '{}'::jsonb
);
create index participantes_combate_idx on public.combate_participantes (combate_id, ordem);

create table public.combate_segredos (
  participante_id uuid primary key references public.combate_participantes (id) on delete cascade,
  estado_real jsonb not null default '{}'::jsonb       -- vida, mana, ficha, Desespero reais
);

-- ---------- Log de eventos e economia ----------
create table public.eventos (
  id bigint generated always as identity primary key,
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  combate_id uuid references public.combates (id) on delete set null,
  autor_id uuid references public.perfis (id),
  tipo text not null,
  visibilidade text not null default 'publico' check (visibilidade in ('publico', 'mestre', 'selecionados')),
  visivel_para uuid[] not null default '{}',
  dados jsonb not null default '{}'::jsonb,
  alvo_tabela text,
  alvo_id uuid,
  antes jsonb,
  depois jsonb,
  revertido_em timestamptz,
  revertido_por uuid references public.perfis (id),
  criado_em timestamptz not null default now()
);
create index eventos_campanha_idx on public.eventos (campanha_id, id desc);

create table public.transacoes (
  id uuid primary key default gen_random_uuid(),
  campanha_id uuid not null references public.campanhas (id) on delete cascade,
  personagem_id uuid references public.personagens (id) on delete set null,
  tipo text not null check (tipo in ('compra', 'venda', 'troca', 'servico', 'recompensa', 'perda', 'ajuste')),
  valor int not null,                                  -- positivo entra, negativo sai
  dados jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index transacoes_personagem_idx on public.transacoes (personagem_id);

-- ---------- Funções auxiliares (schema privado, fora da API) ----------
create or replace function privado.papel_em(p_campanha uuid)
returns public.papel_campanha
language sql stable security definer set search_path = ''
as $$
  select m.papel from public.membros m
  where m.campanha_id = p_campanha and m.usuario_id = (select auth.uid())
$$;

create or replace function privado.eh_membro(p_campanha uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.campanha_id = p_campanha and m.usuario_id = (select auth.uid())
  )
$$;

create or replace function privado.eh_mestre(p_campanha uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membros m
    where m.campanha_id = p_campanha
      and m.usuario_id = (select auth.uid())
      and m.papel in ('mestre', 'co_mestre')
  )
$$;

create or replace function privado.eh_dono(p_campanha uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.campanhas c
    where c.id = p_campanha and c.dono_id = (select auth.uid())
  )
$$;

create or replace function privado.compartilha_campanha(p_usuario uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.membros a
    join public.membros b on b.campanha_id = a.campanha_id
    where a.usuario_id = (select auth.uid()) and b.usuario_id = p_usuario
  )
$$;

create or replace function privado.campanha_do_personagem(p_personagem uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select p.campanha_id from public.personagens p where p.id = p_personagem $$;

create or replace function privado.campanha_do_combate(p_combate uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select c.campanha_id from public.combates c where c.id = p_combate $$;

create or replace function privado.dono_do_personagem(p_personagem uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.personagens p
    where p.id = p_personagem and p.dono_id = (select auth.uid()) and p.controle = 'jogador'
  )
$$;

create or replace function privado.periodo_do_dia(p_relogio_s bigint)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when ((p_relogio_s % 86400) / 3600) < 6 then 'madrugada'
    when ((p_relogio_s % 86400) / 3600) < 12 then 'manha'
    when ((p_relogio_s % 86400) / 3600) < 18 then 'tarde'
    else 'noite'
  end
$$;

-- ---------- Gatilhos ----------
create or replace function privado.novo_usuario()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.perfis (id, nome_exibicao)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1), 'Jogador'))
  on conflict (id) do nothing;
  return new;
end
$$;

create trigger novo_usuario_perfil
after insert on auth.users
for each row execute function privado.novo_usuario();

create or replace function privado.nova_campanha()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.membros (campanha_id, usuario_id, papel) values (new.id, new.dono_id, 'mestre');
  insert into public.relogios (campanha_id) values (new.id);
  return new;
end
$$;

create trigger campanha_inicial
after insert on public.campanhas
for each row execute function privado.nova_campanha();

create or replace function privado.toca_atualizado_em()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end
$$;

create trigger b_toca_personagens before update on public.personagens
for each row execute function privado.toca_atualizado_em();

-- Versionamento da biblioteca: cada mudança de nome ou dados guarda a versão anterior.
create or replace function privado.versionar_biblioteca()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.dados is distinct from old.dados or new.nome is distinct from old.nome then
    insert into public.biblioteca_versoes (biblioteca_id, versao, nome, dados)
    values (old.id, old.versao, old.nome, old.dados)
    on conflict (biblioteca_id, versao) do nothing;
    new.versao := old.versao + 1;
  end if;
  new.atualizado_em := now();
  return new;
end
$$;

create trigger versionar_biblioteca before update on public.biblioteca
for each row execute function privado.versionar_biblioteca();

-- Só o servidor (ou o mestre) altera campos controlados da ficha.
-- Chamadas feitas por funções security definer ou pelo service_role passam (current_user diferente).
create or replace function privado.proteger_personagem()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_livres text[] := array['nome', 'idade', 'historia', 'anotacoes', 'campos_livres', 'atualizado_em'];
begin
  if current_user <> 'authenticated' then return new; end if;
  if privado.eh_mestre(old.campanha_id) then return new; end if;
  if (to_jsonb(new) - v_livres) is distinct from (to_jsonb(old) - v_livres) then
    raise exception 'Jogadores só podem editar os campos livres da ficha.' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger a_proteger_personagem before update on public.personagens
for each row execute function privado.proteger_personagem();

-- O jogador só move itens entre carregado, guardado e equipado.
create or replace function privado.proteger_item()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_livres text[] := array['local', 'slot'];
begin
  if current_user <> 'authenticated' then return new; end if;
  if privado.eh_mestre(old.campanha_id) then return new; end if;
  if (to_jsonb(new) - v_livres) is distinct from (to_jsonb(old) - v_livres)
     or new.local not in ('carregado', 'guardado', 'equipado') then
    raise exception 'Jogadores só podem mover itens entre carregado, guardado e equipado.' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger a_proteger_item before update on public.itens
for each row execute function privado.proteger_item();

-- Dono e código de convite só mudam por funções do servidor.
create or replace function privado.proteger_campanha()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     and (new.dono_id is distinct from old.dono_id or new.codigo_convite is distinct from old.codigo_convite) then
    raise exception 'Dono e código de convite não podem ser alterados diretamente.' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger a_proteger_campanha before update on public.campanhas
for each row execute function privado.proteger_campanha();

-- O dono não pode sair nem ser removido da própria campanha (a exclusão em cascata passa).
create or replace function privado.proteger_dono_membro()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if exists (select 1 from public.campanhas c where c.id = old.campanha_id and c.dono_id = old.usuario_id) then
    raise exception 'O dono não pode ser removido da campanha.' using errcode = '42501';
  end if;
  return old;
end
$$;

create trigger proteger_dono_membro before delete on public.membros
for each row execute function privado.proteger_dono_membro();
