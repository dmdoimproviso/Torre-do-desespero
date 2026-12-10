-- Teste de permissões (roda numa transação e desfaz tudo no fim).
-- Uso (banco local do Supabase):  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/permissoes.sql
-- Cada bloco "reset role / set_config / set local role" simula um usuário logado.

\set ON_ERROR_STOP on
begin;

-- Usuários: mestre (a1), jogador 1 (a2), jogador 2 (a3). O gatilho cria os perfis.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'mestre@teste.dev', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'j1@teste.dev', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'j2@teste.dev', 'authenticated', 'authenticated');

-- ============ MESTRE cria a campanha e o conteúdo ============
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

insert into public.campanhas (id, nome, dono_id)
values ('00000000-0000-0000-0000-0000000000c1', 'Torre de Teste', '00000000-0000-0000-0000-0000000000a1');

do $$
begin
  assert (select papel from public.membros where campanha_id = '00000000-0000-0000-0000-0000000000c1'
          and usuario_id = '00000000-0000-0000-0000-0000000000a1') = 'mestre', 'dono deveria ser mestre';
  assert exists (select 1 from public.relogios where campanha_id = '00000000-0000-0000-0000-0000000000c1'), 'relógio deveria existir';
end $$;

insert into public.personagens (id, campanha_id, dono_id, nome, atributos, vida_atual, mana_atual) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2',
   'Aria', '{"FOR":11,"RES":11}', 43, 22),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a3',
   'Bruno', '{"FOR":12,"RES":10}', 40, 20);

insert into public.biblioteca (campanha_id, tipo, chave, nome, publico) values
  ('00000000-0000-0000-0000-0000000000c1', 'material', 'mat_ferro', 'Ferro', true),
  ('00000000-0000-0000-0000-0000000000c1', 'criatura', 'mon_chefe', 'Rei do Lodo', false);

select public.configurar_relogio('00000000-0000-0000-0000-0000000000c1', 'exploracao', 600, 'oculta', '{}');
select public.avancar_relogio('00000000-0000-0000-0000-0000000000c1', 3600, 'viagem');

insert into public.ofertas (id, campanha_id, personagem_id, tipo, conteudo, estado) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1',
   '00000000-0000-0000-0000-0000000000b1', 'habilidade',
   '{"termos":["frm_agulha","cmp_gelo"]}', 'pendente');

reset role;
create temp table ctx as
  select codigo_convite from public.campanhas where id = '00000000-0000-0000-0000-0000000000c1';
grant select on ctx to authenticated;

-- ============ JOGADOR 1 ============
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

select public.entrar_na_campanha((select codigo_convite from ctx));

do $$
declare v int;
begin
  assert (select count(*) from public.personagens) = 1, 'jogador deveria ver só a própria ficha';
  assert (select count(*) from public.biblioteca) = 1, 'jogador deveria ver só a biblioteca pública';
  assert (select count(*) from public.relogios) = 0, 'jogador não lê a tabela do relógio';
  assert public.visao_relogio('00000000-0000-0000-0000-0000000000c1') = '{}'::jsonb, 'tempo oculto não deve vazar';
  assert (select count(*) from public.eventos where tipo = 'tempo') = 0, 'log de tempo oculto não deve vazar';

  update public.personagens set nome = 'Aria Lume', historia = 'Veio do norte' where id = '00000000-0000-0000-0000-0000000000b1';
  get diagnostics v = row_count;
  assert v = 1, 'jogador deveria editar campos livres';

  begin
    update public.personagens set atributos = '{"FOR":30}' where id = '00000000-0000-0000-0000-0000000000b1';
    raise exception 'FALHA: jogador editou atributos';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.personagens set moedas = 9999 where id = '00000000-0000-0000-0000-0000000000b1';
    raise exception 'FALHA: jogador editou moedas';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.aplicar_moedas('00000000-0000-0000-0000-0000000000b1', 100, 'ajuste');
    raise exception 'FALHA: jogador chamou função do servidor';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.eventos (campanha_id, autor_id, tipo, dados)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'rolagem', '{}');
    raise exception 'FALHA: jogador forjou rolagem';
  exception when insufficient_privilege or check_violation then null;
  end;

  insert into public.eventos (campanha_id, autor_id, tipo, dados)
  values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'chat', '{"texto":"oi"}');

  assert (select count(*) from public.ofertas) = 1, 'jogador deveria ver a própria oferta pendente';
  perform public.responder_oferta('00000000-0000-0000-0000-0000000000d1', true);
  assert (select count(*) from public.personagem_habilidades) = 1, 'aceitar oferta deveria criar a habilidade';
end $$;

-- ============ JOGADOR 2 ============
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;

select public.entrar_na_campanha((select codigo_convite from ctx));

do $$
declare v int;
begin
  assert (select count(*) from public.personagens where id = '00000000-0000-0000-0000-0000000000b1') = 0,
    'jogador 2 não vê a ficha do jogador 1';
  assert (select count(*) from public.personagens_publicos where id = '00000000-0000-0000-0000-0000000000b1') = 0,
    'ficha privada não aparece na view pública';
  update public.personagens set nome = 'Hack' where id = '00000000-0000-0000-0000-0000000000b1';
  get diagnostics v = row_count;
  assert v = 0, 'jogador 2 não edita ficha alheia';
  assert (select count(*) from public.ofertas) = 0, 'jogador 2 não vê ofertas alheias';
end $$;

-- ============ MESTRE libera a ficha básica de Aria ============
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

update public.personagens set visibilidade_ficha = 'basica' where id = '00000000-0000-0000-0000-0000000000b1';

do $$
begin
  assert (select count(*) from public.personagens) = 2, 'mestre vê todas as fichas';
  assert (select count(*) from public.biblioteca) = 2, 'mestre vê toda a biblioteca';
  assert (select count(*) from public.eventos) >= 4, 'mestre vê o log completo';
end $$;

-- ============ JOGADOR 2 de novo: ficha básica liberada, sem atributos ============
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  assert (select count(*) from public.personagens_publicos where id = '00000000-0000-0000-0000-0000000000b1') = 1,
    'ficha básica deveria aparecer';
  assert (select atributos from public.personagens_publicos where id = '00000000-0000-0000-0000-0000000000b1') is null,
    'ficha básica não mostra atributos';
end $$;

-- ============ SERVIDOR (service_role) ============
reset role;
do $$
declare v int;
begin
  v := public.aplicar_moedas('00000000-0000-0000-0000-0000000000b1', -30, 'compra');
  assert v = 70, 'saldo deveria ser 70';
  begin
    perform public.aplicar_moedas('00000000-0000-0000-0000-0000000000b1', -500, 'compra');
    raise exception 'FALHA: permitiu saldo negativo';
  exception when others then
    assert sqlerrm like 'Moedas insuficientes%', 'erro inesperado: ' || sqlerrm;
  end;
  assert public.aplicar_renascimento('00000000-0000-0000-0000-0000000000b1', 10, 43, 22) = 1, 'primeira morte';
  perform public.aplicar_morte_verdadeira('00000000-0000-0000-0000-0000000000b1', '[{"tipo":"ritual"}]');
end $$;

-- ============ JOGADOR 1 após a morte verdadeira ============
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  assert (select count(*) from public.personagens) = 0, 'a ficha passou ao mestre';
  assert (select estado from public.personagens_publicos where id = '00000000-0000-0000-0000-0000000000b1') = 'morte_verdadeira',
    'o jogador ainda vê o estado do personagem';
end $$;

reset role;
do $$ begin raise notice 'Todos os testes de permissão passaram.'; end $$;
rollback;
