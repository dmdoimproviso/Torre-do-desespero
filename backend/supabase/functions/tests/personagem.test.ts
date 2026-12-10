import { test } from "node:test";
import assert from "node:assert/strict";
import { ATRIBUTOS, criarRng } from "../_shared/regras/index.js";
import { concederPontos, confirmarAtributos, criarFicha, gastarPontos, novaRolagem, salvarRascunho, valoresRestantes } from "../_shared/servicos/personagem.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OBSERVADOR, OUTRO, cenario } from "./cenario.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));
const ficha = { nome: "Lia", altura_m: 1.7, peso_kg: 70 };
/** Um valor por atributo, na ordem em que foram rolados. */
const emOrdem = () => Object.fromEntries(ATRIBUTOS.map((a, i) => [a, i]));
const inversa = () => Object.fromEntries([...ATRIBUTOS].reverse().map((a, i) => [a, i]));

test("acesso: só membros da campanha", async () => {
  const db = cenario();
  assert.equal((await obterChamador(db, "u1", "camp1")).papel, "jogador");
  assert.equal(await status(obterChamador(db, "intruso", "camp1")), 403);
});

test("etapa 1: a ficha nasce sem atributos, com os 11 valores rolados no servidor", async () => {
  const db = cenario();
  const r = await criarFicha(db, OUTRO, "camp1", criarRng(1), ficha);
  assert.equal(r.valores.length, 11);
  assert.ok(r.valores.every((v) => v >= 4 && v <= 16));
  assert.equal(r.restantes.length, 11);
  const pj = db.achar("personagens", r.personagemId);
  assert.deepEqual(pj.atributos, {});
  assert.equal(pj.atributos_confirmados, false);
  assert.equal(pj.moedas, 100);
  assert.equal(await status(criarFicha(db, OUTRO, "camp1", criarRng(2), ficha)), 409);
  assert.equal(await status(criarFicha(db, OBSERVADOR, "camp1", criarRng(2), ficha)), 403);
  assert.equal(await status(criarFicha(db, JOGADOR, "camp1", criarRng(2), { ...ficha, nome: " " })), 422);
  assert.equal(await status(criarFicha(db, JOGADOR, "camp1", criarRng(2), { ...ficha, altura_m: 9 })), 422);
  assert.equal(await status(criarFicha(db, JOGADOR, "camp1", criarRng(2), { ...ficha, peso_kg: 5 })), 422);
});

test("distribuição: cada valor usado sai da lista; o rascunho guarda o progresso", async () => {
  const db = cenario();
  const { rolagemId, valores } = await criarFicha(db, OUTRO, "camp1", criarRng(3), ficha);
  const a = await salvarRascunho(db, OUTRO, rolagemId, { FOR: 4, RES: 0 });
  assert.equal(a.restantes.length, 9);
  assert.ok(!a.restantes.some((v) => v.indice === 4 || v.indice === 0));
  assert.equal(db.achar("rolagens_iniciais", rolagemId).rascunho.FOR, 4);
  assert.equal(valoresRestantes(valores, {}).length, 11);
  assert.equal(await status(salvarRascunho(db, OUTRO, rolagemId, { FOR: 1, RES: 1 })), 422);
  assert.equal(await status(salvarRascunho(db, OUTRO, rolagemId, { FOR: 11 })), 422);
  assert.equal(await status(salvarRascunho(db, OUTRO, rolagemId, { XXX: 1 } as never)), 422);
  assert.equal(await status(salvarRascunho(db, JOGADOR, rolagemId, { FOR: 1 })), 404);
});

test("confirmar: exige todos os atributos, calcula vida e mana e trava a ficha", async () => {
  const db = cenario();
  const { rolagemId, personagemId, valores } = await criarFicha(db, OUTRO, "camp1", criarRng(4), ficha);
  const parcial = emOrdem();
  delete (parcial as Record<string, number>).PER;
  assert.equal(await status(confirmarAtributos(db, OUTRO, rolagemId, parcial)), 422);
  const r = await confirmarAtributos(db, OUTRO, rolagemId, inversa());
  assert.equal(r.atributos.PER, valores[0]);
  assert.equal(r.atributos.FOR, valores[10]);
  const pj = db.achar("personagens", personagemId);
  assert.equal(pj.atributos_confirmados, true);
  assert.equal(pj.vida_atual, 10 + Math.floor(((2 * r.atributos.RES + r.atributos.VON) / 3) * 3));
  assert.equal(pj.mana_atual, r.manaMax);
  assert.equal(await status(confirmarAtributos(db, OUTRO, rolagemId, inversa())), 409);
  assert.equal(await status(salvarRascunho(db, OUTRO, rolagemId, { FOR: 1 })), 409);
  assert.equal(await status(novaRolagem(db, MESTRE, personagemId, criarRng(5))), 409);
});

test("raça e núcleo: só se liberados; bônus somam depois da distribuição", async () => {
  const db = cenario();
  db.semear("biblioteca", [
    { id: "raca1", campanha_id: "camp1", tipo: "raca", chave: "rac_draconiano", nome: "Draconiano", publico: false, dados: { bonus_atributos: { FOR: 2 }, bonus_vida: 5 } },
    { id: "nuc1", campanha_id: "camp1", tipo: "nucleo", chave: "nuc_fogo", nome: "Fogo", publico: true, dados: { bonus_mana: 3 } },
  ]);
  const f = { ...ficha, fontes: { raca: "rac_draconiano", nucleos: ["nuc_fogo"] } };
  assert.equal(await status(criarFicha(db, OUTRO, "camp1", criarRng(6), f)), 403);
  db.semear("liberacoes", [{ biblioteca_id: "raca1", usuario_id: "u2" }]);
  const { rolagemId, personagemId, valores } = await criarFicha(db, OUTRO, "camp1", criarRng(6), f);
  assert.deepEqual(db.achar("personagens", personagemId).fontes, { raca: "rac_draconiano", nucleos: ["nuc_fogo"] });
  const r = await confirmarAtributos(db, OUTRO, rolagemId, emOrdem());
  assert.equal(r.atributos.FOR, valores[0]! + 2);
  assert.equal(r.vidaMax, 10 + Math.floor(((2 * r.atributos.RES + r.atributos.VON) / 3) * 3) + 5);
});

test("nova rolagem: só o mestre, enquanto os atributos não foram confirmados", async () => {
  const db = cenario();
  const { personagemId, valores } = await criarFicha(db, OUTRO, "camp1", criarRng(7), ficha);
  assert.equal(await status(novaRolagem(db, OUTRO, personagemId, criarRng(8))), 403);
  const n = await novaRolagem(db, MESTRE, personagemId, criarRng(8));
  assert.notDeepEqual(n.valores, valores);
});

test("pontos de atributo: o mestre envia, o jogador distribui como quiser", async () => {
  const db = cenario();
  assert.equal(await status(concederPontos(db, JOGADOR, "pj1", 3)), 403);
  assert.equal(await status(concederPontos(db, MESTRE, "pj1", 0)), 422);
  assert.equal((await concederPontos(db, MESTRE, "pj1", 5)).disponiveis, 5);
  assert.equal(await status(gastarPontos(db, OUTRO, "pj1", { FOR: 1 })), 403);
  assert.equal(await status(gastarPontos(db, JOGADOR, "pj1", { FOR: 6 })), 409);
  assert.equal(await status(gastarPontos(db, JOGADOR, "pj1", { XX: 1 } as never)), 422);
  assert.equal(await status(gastarPontos(db, JOGADOR, "pj1", { FOR: -1 })), 422);
  const r = await gastarPontos(db, JOGADOR, "pj1", { FOR: 3, AGI: 1 });
  assert.equal(r.atributos.FOR, 13);
  assert.equal(r.atributos.AGI, 11);
  assert.equal(r.pontosRestantes, 1);
  assert.equal(db.achar("personagens", "pj1").atributos.FOR, 13);
  assert.equal(await status(gastarPontos(db, JOGADOR, "pj1", { FOR: 2 })), 409);
  await gastarPontos(db, JOGADOR, "pj1", { INT: 1 });
  assert.equal(await status(gastarPontos(db, JOGADOR, "pj1", { INT: 1 })), 409);
  const nova = await criarFicha(db, OUTRO, "camp1", criarRng(9), ficha);
  assert.equal(await status(concederPontos(db, MESTRE, nova.personagemId, 2)), 409);
});
