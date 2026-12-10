import { test } from "node:test";
import assert from "node:assert/strict";
import { desequipar, equipar, moverItem } from "../_shared/servicos/inventario.ts";
import { adicionarParticipantes } from "../_shared/servicos/combate.ts";
import { aplicarModificador, removerModificador } from "../_shared/servicos/modificadores.ts";
import { mudarAndar } from "../_shared/servicos/andar.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OUTRO, cenario, combateAtivo, darItem } from "./cenario.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));
const er = (db: ReturnType<typeof cenario>, id: string) => db.achar("combate_segredos", id, "participante_id").estado_real;
const eq = (itemId: string, slot: string) => ({ personagemId: "pj1", itemId, slot: slot as never });

test("equipar: cada peça no seu espaço; troca devolve o anterior à mochila", async () => {
  const db = cenario();
  darItem(db, "elmo1", { tipo: "armadura", peca: "elmo", categoria: "leve" });
  darItem(db, "elmo2", { tipo: "armadura", peca: "elmo", categoria: "pesada" });
  darItem(db, "peito", { tipo: "armadura", peca: "peitoral", categoria: "media" });
  assert.equal(await status(equipar(db, OUTRO, eq("elmo1", "elmo"))), 403);
  assert.equal(await status(equipar(db, JOGADOR, eq("elmo1", "peitoral"))), 422);
  assert.equal((await equipar(db, JOGADOR, eq("elmo1", "elmo"))).slot, "elmo");
  assert.equal(await status(equipar(db, JOGADOR, eq("elmo1", "elmo"))), 409);
  const troca = await equipar(db, JOGADOR, eq("elmo2", "elmo"));
  assert.equal(troca.substituido, "elmo1");
  assert.equal(db.achar("itens", "elmo1").local, "carregado");
  assert.equal(db.achar("itens", "elmo2").slot, "elmo");
  await equipar(db, JOGADOR, eq("peito", "peitoral"));
  const d = await desequipar(db, JOGADOR, "pj1", "peito");
  assert.equal(d.desequipado, "peito");
  assert.equal(db.achar("itens", "peito").local, "carregado");
  assert.equal(await status(desequipar(db, JOGADOR, "pj1", "peito")), 404);
});

test("armas: principal, até 2 adicionais; duas mãos não combina com escudo", async () => {
  const db = cenario();
  darItem(db, "a1", { tipo: "arma", categoria_arma: "leve" });
  darItem(db, "a2", { tipo: "arma", categoria_arma: "leve" });
  darItem(db, "a3", { tipo: "arma", categoria_arma: "leve" });
  darItem(db, "montante", { tipo: "arma", categoria_arma: "pesada" });
  darItem(db, "escudo", { tipo: "escudo" });
  await equipar(db, JOGADOR, eq("a1", "arma_adicional"));
  await equipar(db, JOGADOR, eq("a2", "arma_adicional"));
  assert.equal(await status(equipar(db, JOGADOR, eq("a3", "arma_adicional"))), 409);
  await equipar(db, JOGADOR, eq("escudo", "escudo"));
  assert.equal(await status(equipar(db, JOGADOR, eq("montante", "arma_principal"))), 409);
  await desequipar(db, JOGADOR, "pj1", "escudo");
  const r = await equipar(db, JOGADOR, eq("montante", "arma_principal"));
  assert.ok(r.avisos.some((a) => a.includes("Exigência")));
  assert.equal(await status(equipar(db, JOGADOR, eq("escudo", "escudo"))), 409);
});

test("mochila e guardado: peso cabe na carga (FOR × 6 kg) e as moedas pesam", async () => {
  const db = cenario(); // FOR 10 → 60 kg; 100 moedas = 1 kg
  darItem(db, "pedra", { tipo: "carga" }, { peso_kg: 70, local: "guardado" });
  darItem(db, "bau", { tipo: "carga" }, { peso_kg: 30, local: "guardado" });
  const a = await moverItem(db, JOGADOR, "pj1", "bau", "carregado");
  assert.equal(a.carga.pesoKg, 31);
  assert.equal(await status(moverItem(db, JOGADOR, "pj1", "bau", "carregado")), 409);
  await moverItem(db, JOGADOR, "pj1", "bau", "guardado");
  assert.equal(await status(moverItem(db, JOGADOR, "pj1", "pedra", "carregado")), 409);
  darItem(db, "leve", { tipo: "carga" }, { peso_kg: 40, local: "guardado" });
  const ok = await moverItem(db, JOGADOR, "pj1", "leve", "carregado");
  assert.equal(ok.carga.pesoKg, 41);
  assert.equal(ok.carga.sobrecarregado, true);
  darItem(db, "e", { tipo: "arma", categoria_arma: "leve" }, { local: "equipado", slot: "arma_principal" });
  assert.equal(await status(moverItem(db, JOGADOR, "pj1", "e", "guardado")), 409);
});

test("em combate o jogador não mexe no inventário; o mestre pode", async () => {
  const db = cenario();
  darItem(db, "elmo1", { tipo: "armadura", peca: "elmo", categoria: "leve" });
  await combateAtivo(db);
  assert.equal(await status(equipar(db, JOGADOR, eq("elmo1", "elmo"))), 409);
  assert.equal(await status(equipar(db, MESTRE, eq("elmo1", "elmo"))), 200);
});

test("o equipamento vale em combate: peças somam defesa, arma entra no ataque, bônus de itens somam atributo", async () => {
  const db = cenario();
  darItem(db, "peito", { tipo: "armadura", peca: "peitoral", categoria: "pesada" }, { local: "equipado", slot: "peitoral" });
  darItem(db, "calca", { tipo: "armadura", peca: "calcas", categoria: "leve" }, { local: "equipado", slot: "calcas" });
  darItem(db, "anel", { tipo: "joia", bonus_atributos: { FOR: 2 } }, { local: "equipado", slot: "anel" });
  darItem(db, "lamina", { tipo: "arma", categoria_arma: "media", tipo_dano: "cortante" }, { local: "equipado", slot: "arma_principal" });
  darItem(db, "adaga", { tipo: "arma", categoria_arma: "leve", tipo_dano: "cortante" }, { local: "equipado", slot: "arma_adicional" });
  const { pj } = await combateAtivo(db);
  const e = er(db, pj);
  assert.ok(Math.abs(e.defesas.RP - (12 * 0.4 + 4 * 0.2)) < 1e-9);
  assert.equal(e.limiteModAGI, 0);
  assert.equal(e.atributos.FOR, 12);
  assert.equal(e.armaEquipada.arma.categoria, "media");
});

test("modificadores: buff, debuff, tempo e regra da biblioteca; os mods do andar recalculam", async () => {
  const db = cenario();
  assert.equal(await status(aplicarModificador(db, JOGADOR, "pj1", { nome: "x", efeitos: [{ atributo: "FOR", valor: 1 }] })), 403);
  assert.equal(await status(aplicarModificador(db, MESTRE, "pj1", { nome: "x", efeitos: [] })), 422);
  assert.equal(await status(aplicarModificador(db, MESTRE, "pj1", { nome: " ", efeitos: [{ atributo: "FOR", valor: 1 }] })), 422);
  const a = await aplicarModificador(db, MESTRE, "pj1", { nome: "Bênção", tipo: "buff", efeitos: [{ atributo: "FOR", valor: 4 }, { atributo: "RES", valor: -3 }], duracao_s: 3600 });
  assert.equal(a.antes.atributosEfetivos.FOR, 10);
  assert.equal(a.depois.atributosEfetivos.FOR, 14);
  assert.equal(a.depois.atributosEfetivos.RES, 7);
  assert.equal(a.depois.mods.FOR, 2);
  assert.equal(db.achar("personagens", "pj1").modificadores[0].ate_s, 3600);
  assert.equal(db.achar("personagens", "pj1").atributos.FOR, 10);

  db.semear("biblioteca", [{ id: "reg1", campanha_id: "camp1", tipo: "modificador", chave: "mod_sangue_frio", nome: "Sangue frio", publico: false, dados: { tipo: "buff", efeitos: [{ atributo: "VON", valor: 2 }] } }]);
  const b = await aplicarModificador(db, MESTRE, "pj1", { regra: "mod_sangue_frio" });
  assert.equal(b.depois.atributosEfetivos.VON, 12);
  assert.equal(await status(aplicarModificador(db, MESTRE, "pj1", { regra: "nao_existe" })), 404);

  const { pj } = await combateAtivo(db);
  assert.equal(er(db, pj).atributos.FOR, 14);
  assert.equal(await status(removerModificador(db, MESTRE, "pj1", "nada")), 404);
});

test("modificador expirado pelo relógio deixa de valer", async () => {
  const db = cenario();
  await aplicarModificador(db, MESTRE, "pj1", { nome: "Veneno", tipo: "debuff", efeitos: [{ atributo: "RES", valor: -4 }], duracao_s: 600 });
  db.achar("relogios", "camp1", "campanha_id").relogio_s = 5000;
  const { pj } = await combateAtivo(db);
  assert.equal(er(db, pj).atributos.RES, 10);
  const r = await removerModificador(db, MESTRE, "pj1", db.achar("personagens", "pj1").modificadores[0].id);
  assert.equal(r.depois.atributosEfetivos.RES, 10);
});

test("mudar de andar: o número muda e os mods do andar passam a valer", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").atributos.FOR = 20;
  assert.equal(await status(mudarAndar(db, JOGADOR, { campanhaId: "camp1", andar: 1 })), 403);
  assert.equal(await status(mudarAndar(db, MESTRE, { campanhaId: "camp1", andar: -1 })), 422);
  const r = await mudarAndar(db, MESTRE, { campanhaId: "camp1", andar: 1 });
  assert.equal(r.personagens[0]!.mods.FOR[0], 5);
  assert.equal(r.personagens[0]!.mods.FOR[1], 0);
  assert.equal(r.personagens[0]!.mods.INT[1], -3);
  assert.equal(db.achar("personagens", "pj1").andar_atual, 1);
  assert.equal(db.achar("campanhas", "camp1").andar_atual, 1);
  assert.equal(r.campanhaMudou, true);
  assert.equal(db.t("eventos").some((e) => e.tipo === "andar_alterado" && e.visivel_para.includes("u1")), true);

  db.achar("personagens", "pj1").atributos.FOR = 30;
  const volta = await mudarAndar(db, MESTRE, { campanhaId: "camp1", andar: 0, personagemIds: ["pj1"] });
  assert.equal(volta.personagens[0]!.mods.FOR[1], 10);
  assert.equal(volta.campanhaMudou, false);
  assert.equal(await status(mudarAndar(db, MESTRE, { campanhaId: "camp1", andar: 2, personagemIds: ["inexistente"] })), 404);
});

test("andar: não muda em combate, e o combate exige os participantes no mesmo andar", async () => {
  const db = cenario();
  await combateAtivo(db);
  assert.equal(await status(mudarAndar(db, MESTRE, { campanhaId: "camp1", andar: 2 })), 409);

  const db2 = cenario();
  db2.achar("personagens", "pj1").andar_atual = 1;
  assert.equal(await status(adicionarParticipantes(db2, MESTRE, "cmb1", [{ personagemId: "pj1" }])), 409);
  db2.achar("personagens", "pj1").andar_atual = 0;
  db2.achar("personagens", "pj1").atributos_confirmados = false;
  assert.equal(await status(adicionarParticipantes(db2, MESTRE, "cmb1", [{ personagemId: "pj1" }])), 409);
});
