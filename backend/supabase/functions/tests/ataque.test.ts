import { test } from "node:test";
import assert from "node:assert/strict";
import { atacar } from "../_shared/servicos/ataque.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OUTRO, cenario, combateAtivo, equiparArma } from "./cenario.ts";
import { dados } from "./fake_db.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));
const er = (db: ReturnType<typeof cenario>, id: string) => db.achar("combate_segredos", id, "participante_id").estado_real;
const ataque = (pj: string, mon: string, extra: object = {}) => ({ combateId: "cmb1", participanteId: pj, alvoId: mon, ...extra });

test("mão limpa: teste de FOR e dano 1d4 × FOR ÷ 10", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  const r = await atacar(db, JOGADOR, ataque(pj, mon), dados(12, 18)); // d20 12; d4 = 4
  assert.equal(r.atributo, "FOR");
  assert.equal(r.alvo.acertou, true);
  assert.equal(r.alvo.dano, 4); // ⌊4 × 10 ÷ 10⌋
  assert.equal(er(db, mon).vida, 36);
  assert.equal(db.achar("combate_participantes", pj).slots.acao, false);
  assert.equal(r.alvo.detalhe, undefined);
  assert.equal(db.t("eventos").find((e) => e.tipo === "ataque").visibilidade, "publico");
  assert.equal(db.t("eventos").find((e) => e.tipo === "ataque_detalhe").visibilidade, "mestre");
  assert.equal(er(db, pj).mana, 21); // ataque básico não gasta mana
});

test("mão limpa: FOR maior dá mais dano; crítico ×1,5; armadura do alvo reduz", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").atributos.FOR = 20;
  const { pj, mon } = await combateAtivo(db);
  const r = await atacar(db, JOGADOR, ataque(pj, mon), dados(20, 18)); // crítico; d4 = 4 → 4 × 2 = 8 → ×1,5
  assert.equal(r.alvo.critico, true);
  assert.equal(r.alvo.dano, 12);

  const db2 = cenario();
  const c2 = await combateAtivo(db2);
  er(db2, c2.mon).defesas.RF = 10; // 50% de redução
  const r2 = await atacar(db2, JOGADOR, ataque(c2.pj, c2.mon), dados(12, 18));
  assert.equal(r2.alvo.dano, 2);
});

test("arma: teste de MAN e dano pelos dados da arma", async () => {
  const db = cenario();
  equiparArma(db, { categoria_arma: "media" });
  const { pj, mon } = await combateAtivo(db);
  const r = await atacar(db, MESTRE, ataque(pj, mon), dados(12, 18)); // d20 12; d8 = 8
  assert.equal(r.atributo, "MAN");
  assert.equal(r.alvo.dano, 8);
  assert.equal(er(db, mon).vida, 32);
  assert.equal(er(db, pj).armaEquipada.arma.categoria, "media");
});

test("foco mágico usa INT e dano do elemento do núcleo", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").fontes = { nucleos: ["fogo"] };
  equiparArma(db, { categoria_arma: "foco_magico" });
  const { pj, mon } = await combateAtivo(db);
  const r = await atacar(db, MESTRE, ataque(pj, mon), dados(12, 18));
  assert.equal(r.atributo, "INT");
  assert.equal(r.alvo.detalhe!.bonus, 4); // mod INT 2 + maestria 2
  assert.equal(db.t("eventos").find((e) => e.tipo === "ataque_detalhe").dados.arma, "foco_magico");
});

test("arma Rápida ataca com o movimento a 50% do dano; sem a propriedade, recusa", async () => {
  const db = cenario();
  equiparArma(db, { categoria_arma: "leve", qualidade: "fina", melhorias: [{ tipo: "propriedade", propriedade: "rapida" }] });
  const { pj, mon } = await combateAtivo(db);
  const r = await atacar(db, JOGADOR, ataque(pj, mon, { usarMovimento: true }), dados(12, 18)); // d6 = 6 → 3
  assert.equal(r.alvo.dano, 3);
  const slots = db.achar("combate_participantes", pj).slots;
  assert.equal(slots.movimento, false);
  assert.equal(slots.acao, true);
  assert.equal(await status(atacar(db, JOGADOR, ataque(pj, mon, { usarMovimento: true }), dados(12, 18))), 409); // movimento usado
  assert.equal((await atacar(db, JOGADOR, ataque(pj, mon), dados(12, 18))).ok, true); // a ação continua livre

  const db2 = cenario();
  equiparArma(db2, { categoria_arma: "media" });
  const c2 = await combateAtivo(db2);
  assert.equal(await status(atacar(db2, JOGADOR, ataque(c2.pj, c2.mon, { usarMovimento: true }), dados(12))), 422);
});

test("exigência da arma não atendida: desvantagem e aviso", async () => {
  const db = cenario();
  equiparArma(db, { categoria_arma: "pesada" }); // FOR 14; Aria tem 10
  const { pj, mon } = await combateAtivo(db);
  const r = await atacar(db, JOGADOR, ataque(pj, mon), dados(18, 3)); // desvantagem: fica o menor (3)
  assert.equal(r.alvo.acertou, false);
  assert.ok(r.avisos.some((a) => a.includes("Exigência")));
});

test("Brutal: 1 vez por alvo, teste de RES; falha deixa Lento", async () => {
  const db = cenario();
  equiparArma(db, { categoria_arma: "media", qualidade: "rara", melhorias: [{ tipo: "propriedade", propriedade: "brutal" }] });
  const { pj, mon } = await combateAtivo(db);
  await atacar(db, MESTRE, ataque(pj, mon), dados(15, 8, 3)); // acerta; RES 3 + 2 < CD 10
  assert.deepEqual(er(db, mon).condicoes.map((c: any) => c.id), ["lento"]);
  assert.deepEqual(er(db, pj).brutalUsado, [mon]);
});

test("turno, slot e permissões", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  assert.equal(await status(atacar(db, OUTRO, ataque(pj, mon), dados(12))), 403);
  assert.equal(await status(atacar(db, JOGADOR, ataque(pj, pj), dados(12))), 422); // alvo é o próprio
  assert.equal(await status(atacar(db, JOGADOR, ataque(pj, "nada"), dados(12))), 404);
  assert.equal(await status(atacar(db, JOGADOR, ataque(pj, mon, { modo: "vantagem" }), dados(12))), 403);
  assert.equal(await status(atacar(db, MESTRE, ataque(mon, pj), dados(12))), 409); // não é a vez do goblin
  await atacar(db, JOGADOR, ataque(pj, mon), dados(12, 18));
  assert.equal(await status(atacar(db, JOGADOR, ataque(pj, mon), dados(12, 18))), 409); // ação já usada
});

test("morte: monstro derrotado; PJ derrubado por monstro comum renasce", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  er(db, mon).vida = 2;
  const r = await atacar(db, JOGADOR, ataque(pj, mon), dados(12, 18));
  assert.equal(r.alvo.derrotado, true);
  assert.equal(er(db, mon).morto, true);
  assert.equal(db.chamou("aplicar_renascimento").length, 0);

  const db2 = cenario();
  const c2 = await combateAtivo(db2);
  er(db2, c2.pj).vida = 3;
  db2.achar("combates", "cmb1").turno_atual = 1;
  const r2 = await atacar(db2, MESTRE, ataque(c2.mon, c2.pj), dados(12, 18)); // goblin: FOR 10 → 4 de dano
  assert.equal(r2.alvo.derrotado, true);
  assert.equal(db2.chamou("aplicar_renascimento").length, 1);
  assert.equal(db2.achar("personagens", "pj1").mortes, 1);
});

test("especializações entram no teste: só as cujas marcas estão no contexto; o mestre declara o contexto", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").especializacoes = [
    { id: "esp_arma", largura: "especializacao", atributo: "MAN", grau: 4, tags: ["arma", "media"], nome: "Espadas médias" },
    { id: "foc_montado", largura: "foco", atributo: "MAN", grau: 6, tags: ["media", "montado"], nome: "Espada montada" },
  ];
  equiparArma(db, { categoria_arma: "media" });
  const { pj, mon } = await combateAtivo(db);
  const r = await atacar(db, MESTRE, ataque(pj, mon), dados(12, 18));
  assert.equal(r.alvo.detalhe!.especializacao, 2); // grau 4, limitado a +2 no nível 1
  assert.equal(r.alvo.detalhe!.bonus, 4);

  const db2 = cenario();
  db2.achar("personagens", "pj1").especializacoes = [
    { id: "foc_montado", largura: "foco", atributo: "MAN", grau: 6, tags: ["media", "montado"], nome: "Espada montada" },
  ];
  equiparArma(db2, { categoria_arma: "media" });
  const c2 = await combateAtivo(db2);
  assert.equal((await atacar(db2, MESTRE, ataque(c2.pj, c2.mon), dados(12, 18))).alvo.detalhe!.especializacao, 0);
  db2.achar("combate_participantes", c2.pj).slots.acao = true;
  assert.equal((await atacar(db2, MESTRE, ataque(c2.pj, c2.mon, { tagsExtra: ["montado"] }), dados(12, 18))).alvo.detalhe!.especializacao, 2);
});
