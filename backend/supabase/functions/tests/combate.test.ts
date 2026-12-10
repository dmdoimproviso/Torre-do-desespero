import { test } from "node:test";
import assert from "node:assert/strict";
import { criarRng } from "../_shared/regras/index.js";
import { adicionarParticipantes, encerrarCombate, iniciarCombate, inicioDeTurno, proximoTurno } from "../_shared/servicos/combate.ts";
import { usarHabilidade } from "../_shared/servicos/acao.ts";
import type { Participante } from "../_shared/tipos.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OBSERVADOR, OUTRO, cenario, combateAtivo } from "./cenario.ts";
import { dados } from "./fake_db.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));
const uso = (pj: string, alvo: string | string[], extra: object = {}, hab = "ph1") =>
  ({ combateId: "cmb1", participanteId: pj, habilidadeId: hab, alvoIds: Array.isArray(alvo) ? alvo : [alvo], ...extra });
const er = (db: ReturnType<typeof cenario>, id: string) => db.achar("combate_segredos", id, "participante_id").estado_real;
/** Passa a vez para o participante de índice `i`. */
const vez = (db: ReturnType<typeof cenario>, i: number) => { db.achar("combates", "cmb1").turno_atual = i; };

test("adicionar participantes monta o estado real e só o mestre faz isso", async () => {
  const db = cenario();
  assert.equal(await status(adicionarParticipantes(db, JOGADOR, "cmb1", [{ personagemId: "pj1" }])), 403);
  const r = await adicionarParticipantes(db, MESTRE, "cmb1", [{ personagemId: "pj1" }, { criaturaId: "bib_mon1", qtd: 2 }]);
  assert.deepEqual(r.participantes.map((p) => p.nome), ["Aria", "Goblin #1", "Goblin #2"]);
  const aria = er(db, r.participantes[0]!.id);
  assert.equal(aria.vidaMax, 40);
  assert.equal(aria.manaMax, 26); // 1,5×14 + 0,5×10
  assert.equal(aria.mana, 21);
  assert.equal(aria.habilidades.length, 3);
  assert.equal(er(db, r.participantes[1]!.id).vida, 40);
  assert.equal(db.achar("combate_participantes", r.participantes[1]!.id).estado_publico.faixa, "ileso");
});

test("usar habilidade: acerto, mana, slot, recarga, vida do alvo e log", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  const r = await usarHabilidade(db, JOGADOR, uso(pj, mon), dados(15));
  assert.equal(r.alvos[0]!.acertou, true);
  assert.equal(r.alvos[0]!.dano, 7);
  assert.equal(r.gastos.mana, 4);
  assert.equal(er(db, mon).vida, 33);
  assert.equal(er(db, pj).mana, 17);
  assert.equal(db.achar("personagens", "pj1").mana_atual, 17);
  const p = db.achar("combate_participantes", pj) as Participante;
  assert.equal(p.slots.acao, false);
  assert.equal(p.recargas.ph1, 1);
  assert.equal(db.achar("combates", "cmb1").rev, 1);
  const publico = db.t("eventos").find((e) => e.tipo === "acao");
  assert.equal(publico.visibilidade, "publico");
  assert.equal(db.t("eventos").find((e) => e.tipo === "acao_detalhe").visibilidade, "mestre");
  assert.equal(r.alvos[0]!.detalhe, undefined); // jogador não recebe o detalhe
});

test("usar habilidade: regras de turno, slot, permissão e recurso", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  assert.equal(await status(usarHabilidade(db, OUTRO, uso(pj, mon), dados(15))), 403);
  assert.equal(await status(usarHabilidade(db, OBSERVADOR, uso(pj, mon), dados(15))), 403);
  assert.equal(await status(usarHabilidade(db, JOGADOR, uso(pj, mon, { modo: "vantagem" }), dados(15))), 403);
  assert.equal(await status(usarHabilidade(db, MESTRE, uso(mon, pj, {}, "mh1"), dados(15))), 409); // não é a vez do goblin
  await usarHabilidade(db, JOGADOR, uso(pj, mon), dados(15));
  assert.equal(await status(usarHabilidade(db, JOGADOR, uso(pj, mon), dados(15))), 409); // ação já usada
  assert.equal(await status(usarHabilidade(db, JOGADOR, uso(pj, mon, {}, "inexistente"), dados(15))), 404);

  const db2 = cenario();
  const c2 = await combateAtivo(db2);
  er(db2, c2.pj).mana = 3;
  assert.equal(await status(usarHabilidade(db2, JOGADOR, uso(c2.pj, c2.mon), dados(15))), 409); // mana
  er(db2, c2.pj).mana = 20;
  db2.achar("combate_participantes", c2.pj).recargas = { ph1: 2 };
  assert.equal(await status(usarHabilidade(db2, JOGADOR, uso(c2.pj, c2.mon), dados(15))), 409); // recarga
  db2.achar("combate_participantes", c2.pj).recargas = {};
  er(db2, c2.pj).condicoes = [{ id: "silenciado", turnos: 2 }];
  assert.equal(await status(usarHabilidade(db2, JOGADOR, uso(c2.pj, c2.mon), dados(15))), 409); // silenciado
});

test("crítico (20 que passa) ×1,5 e erro gasta mana sem causar dano", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  const r = await usarHabilidade(db, JOGADOR, uso(pj, mon), dados(20));
  assert.equal(r.alvos[0]!.critico, true);
  assert.equal(r.alvos[0]!.dano, 10); // ⌊7 × 1,5⌋
  const db2 = cenario();
  const c2 = await combateAtivo(db2);
  const m = await usarHabilidade(db2, JOGADOR, uso(c2.pj, c2.mon), dados(1)); // 1 + 4 < 10
  assert.equal(m.alvos[0]!.acertou, false);
  assert.equal(m.alvos[0]!.dano, 0);
  assert.equal(er(db2, c2.mon).vida, 40);
  assert.equal(er(db2, c2.pj).mana, 17);
});

test("alvo derrotado: monstro fica fora; nenhum renascimento", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  er(db, mon).vida = 3;
  const r = await usarHabilidade(db, JOGADOR, uso(pj, mon), dados(15));
  assert.equal(r.alvos[0]!.derrotado, true);
  assert.equal(er(db, mon).morto, true);
  assert.equal(db.achar("combate_participantes", mon).estado_publico.faixa, "derrotado");
  assert.equal(db.chamou("aplicar_renascimento").length, 0);
  assert.equal(await status(usarHabilidade(db, MESTRE, uso(pj, mon, {}, "ph1"), dados(15))), 409); // ação já usada ou alvo morto
});

test("morte de PJ para monstro comum: renascimento com sugestão de penalidades", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  er(db, pj).vida = 5;
  vez(db, 1);
  const r = await usarHabilidade(db, MESTRE, uso(mon, pj, {}, "mh1"), dados(15));
  assert.equal(r.alvos[0]!.derrotado, true);
  assert.equal(db.chamou("aplicar_renascimento").length, 1);
  assert.equal(db.chamou("aplicar_renascimento")[0]!.args.p_vida, 40);
  const p = db.achar("personagens", "pj1");
  assert.equal(p.mortes, 1);
  assert.equal(p.vida_atual, 40);
  const ev = db.t("eventos").find((e) => e.tipo === "penalidades_sugeridas");
  assert.equal(ev.visibilidade, "mestre");
  assert.equal(ev.dados.sugestao.traco, "leve");
});

test("morte de PJ para NPC nomeado: morte verdadeira, a ficha passa ao mestre", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db, "bib_mon2");
  er(db, pj).vida = 5;
  vez(db, 1);
  await usarHabilidade(db, MESTRE, uso(mon, pj, {}, "mh1"), dados(15));
  assert.equal(db.chamou("aplicar_renascimento").length, 0);
  assert.equal(db.chamou("aplicar_morte_verdadeira").length, 1);
  const p = db.achar("personagens", "pj1");
  assert.equal(p.estado, "morte_verdadeira");
  assert.equal(p.controle, "mestre");
});

test("efeito de condição: falha na resistência aplica; sucesso resiste", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  vez(db, 1);
  await usarHabilidade(db, MESTRE, uso(mon, pj, {}, "mh2"), dados(15, 3)); // ataque 15; resistência 3 + 2 < CD 10
  const cond = er(db, pj).condicoes[0]!;
  assert.equal(cond.id, "queimado");
  assert.equal(cond.turnos, 2);
  assert.ok((cond.danoPorTurno ?? 0) > 0);

  const db2 = cenario();
  const c2 = await combateAtivo(db2);
  vez(db2, 1);
  const r = await usarHabilidade(db2, MESTRE, uso(c2.mon, c2.pj, {}, "mh2"), dados(15, 18)); // 18 + 2 ≥ 10
  assert.equal(er(db2, c2.pj).condicoes.length, 0);
  assert.deepEqual(r.alvos[0]!.resistiu, ["queimado"]);
});

test("área: uma rolagem contra cada alvo; erro causa metade e nenhum efeito; single-target recusa vários", async () => {
  const db = cenario();
  const r0 = await adicionarParticipantes(db, MESTRE, "cmb1", [{ personagemId: "pj1" }, { criaturaId: "bib_mon1", qtd: 2 }]);
  const [pj, g1, g2] = r0.participantes.map((p) => p.id) as [string, string, string];
  Object.assign(db.achar("combates", "cmb1"), { estado: "ativo", turno_atual: 0 });
  db.achar("combate_participantes", pj).ordem = 0;
  assert.equal(await status(usarHabilidade(db, JOGADOR, uso(pj, [g1, g2]), dados(15))), 422); // agulha: um alvo
  const acerto = await usarHabilidade(db, JOGADOR, uso(pj, [g1, g2], {}, "ph2"), dados(12));
  assert.deepEqual(acerto.alvos.map((a) => a.dano), [6, 6]);
  assert.equal(er(db, g1).vida, 34);

  const db2 = cenario();
  const r2 = await adicionarParticipantes(db2, MESTRE, "cmb1", [{ personagemId: "pj1" }, { criaturaId: "bib_mon1", qtd: 2 }]);
  const [pj2, h1, h2] = r2.participantes.map((p) => p.id) as [string, string, string];
  Object.assign(db2.achar("combates", "cmb1"), { estado: "ativo", turno_atual: 0 });
  db2.achar("combate_participantes", pj2).ordem = 0;
  const erro = await usarHabilidade(db2, JOGADOR, uso(pj2, [h1, h2], {}, "ph2"), dados(3));
  assert.deepEqual(erro.alvos.map((a) => a.dano), [3, 3]);
  assert.equal(erro.alvos[0]!.acertou, false);
});

test("barreira absorve dano antes da vida", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  await usarHabilidade(db, JOGADOR, uso(pj, [], {}, "ph3"), dados(10)); // alvo padrão: o próprio ator
  assert.equal(er(db, pj).absorcao?.pontos, 8);
  vez(db, 1);
  const r = await usarHabilidade(db, MESTRE, uso(mon, pj, {}, "mh1"), dados(15)); // soco: 9
  assert.equal(r.alvos[0]!.absorvido, 8);
  assert.equal(r.alvos[0]!.dano, 1);
  assert.equal(er(db, pj).vida, 39);
});

test("conflito de versão: ação sobre estado velho é recusada (40001)", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  const velho = Object.create(db);
  velho.obter = async (t: string, v: string, pk?: string) => {
    const r: any = await db.obter(t, v, pk);
    if (t === "combates" && r) r.rev = 99;
    return r;
  };
  await assert.rejects(usarHabilidade(velho, JOGADOR, uso(pj, mon), dados(15)), (e: any) => e.code === "40001");
});

test("início de turno: recarga, mana, dano contínuo, controle e duração", () => {
  const part = { id: "p", recargas: { ph1: 2, ph2: 1 } } as unknown as Participante;
  const base = {
    vida: 30, vidaMax: 40, mana: 10, manaMax: 26, atributos: { FOR: 10, RES: 10, FUR: 10, AGI: 10, MAN: 10, SOB: 10, VON: 10, CAR: 10, INT: 10, CON: 10, PER: 10 },
    maestria: 2, defesas: { RF: 0, RP: 0, RM: 0 }, limiteModAGI: 99, bonusEsquiva: 0, tipoDanoArma: "impacto" as const, nucleos: [], nomeado: false,
    desespero: 0, condicoes: [{ id: "queimado", turnos: 2, danoPorTurno: 3 }, { id: "paralisado", turnos: 1 }], absorcao: { pontos: 4, turnos: 1 },
    preparando: null, morto: false, habilidades: [], nivel: 1, armaEquipada: null, especializacoes: [], marcasCena: {}, brutalUsado: [],
  };
  const t = inicioDeTurno(part, base, 0);
  assert.deepEqual(t.recargas, { ph1: 1 });
  assert.equal(t.er.mana, 11);
  assert.equal(t.er.vida, 27);
  assert.deepEqual(t.slots, { acao: false, movimento: false, reacao: true });
  assert.deepEqual(t.er.condicoes, [{ id: "queimado", turnos: 1, danoPorTurno: 3 }]);
  assert.equal(t.er.absorcao, null);
  const letal = inicioDeTurno(part, { ...base, vida: 3 }, 0);
  assert.equal(letal.morreu, true);
});

test("iniciar combate: ordena por iniciativa e o primeiro já tem os slots cheios", async () => {
  const db = cenario();
  await adicionarParticipantes(db, MESTRE, "cmb1", [{ personagemId: "pj1" }, { criaturaId: "bib_mon1", qtd: 3 }]);
  assert.equal(await status(iniciarCombate(db, JOGADOR, "cmb1", criarRng(5))), 403);
  const r = await iniciarCombate(db, MESTRE, "cmb1", criarRng(5));
  const inis = r.ordem.map((o) => o.iniciativa);
  assert.deepEqual(inis, [...inis].sort((a, b) => b - a));
  const c = db.achar("combates", "cmb1");
  assert.equal(c.estado, "ativo");
  assert.equal(c.turno_atual, 0);
  assert.equal(await status(iniciarCombate(db, MESTRE, "cmb1", criarRng(5))), 409);
});

test("próximo turno: avança, pula derrotados e, ao fechar a rodada, avança o relógio", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  db.achar("combate_participantes", pj).recargas = { ph1: 2 };
  const a = await proximoTurno(db, MESTRE, "cmb1");
  assert.equal(a.turnoDe, "Goblin");
  assert.equal(a.rodada, 1);
  assert.equal(db.chamou("avancar_relogio").length, 0);
  const b = await proximoTurno(db, MESTRE, "cmb1");
  assert.equal(b.turnoDe, "Aria");
  assert.equal(b.rodada, 2);
  const rel = db.chamou("avancar_relogio");
  assert.equal(rel.length, 1);
  assert.equal(rel[0]!.args.p_segundos, 6);
  assert.equal(rel[0]!.como, "usuario");
  assert.equal(db.achar("combate_participantes", pj).recargas.ph1, 1);
  assert.equal(er(db, pj).mana, 22); // +1 de mana por turno (4% de 26, arredondado para baixo, mínimo 1)

  er(db, mon).morto = true;
  const c = await proximoTurno(db, MESTRE, "cmb1");
  assert.equal(c.turnoDe, "Aria");
  assert.equal(c.rodada, 3);
  assert.equal(await status(proximoTurno(db, JOGADOR, "cmb1")), 403);
});

test("encerrar combate: vida e mana voltam para a ficha", async () => {
  const db = cenario();
  const { pj } = await combateAtivo(db);
  er(db, pj).vida = 12;
  er(db, pj).mana = 5;
  await encerrarCombate(db, MESTRE, "cmb1");
  assert.equal(db.achar("combates", "cmb1").estado, "encerrado");
  assert.equal(db.achar("personagens", "pj1").vida_atual, 12);
  assert.equal(db.achar("personagens", "pj1").mana_atual, 5);
  assert.equal(await status(encerrarCombate(db, MESTRE, "cmb1")), 409);
});
