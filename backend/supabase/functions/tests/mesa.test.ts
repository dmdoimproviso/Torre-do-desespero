import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarPenalidades, sugerirPenalidades } from "../_shared/servicos/penalidades.ts";
import { coletar } from "../_shared/servicos/coleta.ts";
import { equipar, moverItem } from "../_shared/servicos/inventario.ts";
import { concederPontos } from "../_shared/servicos/personagem.ts";
import { desfazer, historico, iguais } from "../_shared/servicos/desfazer.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OUTRO, cenario, darItem } from "./cenario.ts";
import { dados } from "./fake_db.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));

test("penalidades: sugestão progressiva; o mestre aplica o que decidir", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").mortes = 4;
  darItem(db, "lamina", { tipo: "arma", categoria_arma: "media" }, { local: "equipado", slot: "arma_principal" });
  darItem(db, "pocao", {}, { quantidade: 5 });
  darItem(db, "cofre", {}, { local: "guardado" });
  assert.equal(await status(sugerirPenalidades(db, JOGADOR, "pj1")), 403);
  const s = await sugerirPenalidades(db, MESTRE, "pj1");
  assert.equal(s.sugestao.perdaEquipamento, true);
  assert.equal(s.sugestao.bloqueioHabilidade, false);
  assert.equal(s.candidatos.itensEquipados.length, 1);
  assert.equal(s.candidatos.habilidades.length, 3);

  assert.equal(await status(aplicarPenalidades(db, JOGADOR, "pj1", { desespero: 5 })), 403);
  assert.equal(await status(aplicarPenalidades(db, MESTRE, "pj1", { perdaMoedas: 999 })), 422);
  assert.equal(await status(aplicarPenalidades(db, MESTRE, "pj1", { perdaItens: [{ id: "cofre" }] })), 409);
  assert.equal(await status(aplicarPenalidades(db, MESTRE, "pj1", { bloquearHabilidade: { id: "ph1", ate: " " } })), 422);

  const r = await aplicarPenalidades(db, MESTRE, "pj1", {
    desespero: 12, traco: { nome: "Tremor nas mãos", descricao: "Somático", modificadores: [{ atributo: "MAN", valor: -2 }] },
    perdaMoedas: 20, perdaItens: [{ id: "lamina" }, { id: "pocao", qtd: 2 }], bloquearHabilidade: { id: "ph1", ate: "ritual de purificação" },
  });
  const pj = db.achar("personagens", "pj1");
  assert.equal(pj.desespero, 12);
  assert.equal(pj.moedas, 80);
  assert.equal(pj.tracos.length, 1);
  assert.equal(pj.modificadores[0].efeitos[0].valor, -2);
  const lamina = db.achar("itens", "lamina");
  assert.equal(lamina.personagem_id, null);
  assert.equal(lamina.local, "espolio");
  assert.equal(lamina.origem_morte_de, "pj1");
  assert.equal(db.achar("itens", "pocao").quantidade, 3);
  assert.equal(db.t("itens").filter((i) => i.local === "espolio").length, 3);
  assert.equal(db.t("itens").find((i) => i.dados.tipo === "moedas").dados.quantidade, 20);
  assert.equal(db.achar("personagem_habilidades", "ph1").bloqueada, true);
  assert.equal(r.avisos.some((a) => a.includes("Bloqueio")), true);
  assert.equal(db.achar("itens", "cofre").local, "guardado");
});

test("penalidades na primeira morte: avisa quando passa do sugerido", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").mortes = 1;
  darItem(db, "lamina", { tipo: "arma" }, { local: "equipado", slot: "arma_principal" });
  const r = await aplicarPenalidades(db, MESTRE, "pj1", { perdaMoedas: 50, perdaItens: [{ id: "lamina" }] });
  assert.ok(r.avisos.length >= 2);
});

test("coleta: espólio simples sem teste; fora da vista, o jogador não enxerga", async () => {
  const db = cenario();
  darItem(db, "ossos", {}, { local: "espolio", personagem_id: null, visivel_jogadores: true, peso_kg: 2 });
  darItem(db, "oculto", {}, { local: "espolio", personagem_id: null, visivel_jogadores: false });
  assert.equal(await status(coletar(db, JOGADOR, { personagemId: "pj1", itemId: "oculto" }, dados(10))), 404);
  assert.equal(await status(coletar(db, OUTRO, { personagemId: "pj1", itemId: "ossos" }, dados(10))), 403);
  const r = await coletar(db, JOGADOR, { personagemId: "pj1", itemId: "ossos" }, dados(10));
  assert.equal(r.tipo, "espolio");
  assert.equal(db.achar("itens", "ossos").personagem_id, "pj1");
  assert.equal(db.achar("itens", "ossos").local, "carregado");
  assert.equal((await coletar(db, MESTRE, { personagemId: "pj1", itemId: "oculto" }, dados(10))).tipo, "espolio");
});

test("coleta: moedas e limite de carga", async () => {
  const db = cenario();
  darItem(db, "bolsa", { tipo: "moedas", quantidade: 40 }, { local: "espolio", personagem_id: null, visivel_jogadores: true });
  const r = await coletar(db, JOGADOR, { personagemId: "pj1", itemId: "bolsa" }, dados(10));
  assert.equal(r.tipo, "moedas");
  assert.equal(db.achar("personagens", "pj1").moedas, 140);
  assert.equal(db.achar("itens", "bolsa"), undefined);
  darItem(db, "rocha", {}, { local: "espolio", personagem_id: null, visivel_jogadores: true, peso_kg: 200 });
  assert.equal(await status(coletar(db, JOGADOR, { personagemId: "pj1", itemId: "rocha" }, dados(10))), 409);
});

const planta = (disp = 3) => ({ coleta: { material: "erva_lunar", categoria: "vegetal", raridade: "incomum", disponivel: disp, peso_kg: 0.1, nome: "Erva-lunar" } });

test("matéria-prima: sem experiência colhe menos e bruto; com experiência, com maestria", async () => {
  const db = cenario();
  darItem(db, "ponto1", planta(), { local: "espolio", personagem_id: null, visivel_jogadores: true });
  const novato = await coletar(db, JOGADOR, { personagemId: "pj1", itemId: "ponto1" }, dados(18));
  assert.equal(novato.tipo, "materia_prima");
  assert.equal((novato as any).qualidade, "bruta");
  assert.equal((novato as any).quantidade, 1);
  assert.equal((novato as any).experiente, false);
  assert.equal(db.achar("itens", "ponto1").dados.coleta.disponivel, 2);

  db.achar("personagens", "pj1").especializacoes = [{ id: "herb", largura: "especializacao", atributo: "SOB", grau: 2, pai: "x", tags: ["herbalismo"], nome: "Herbalismo" }];
  const mestre = await coletar(db, JOGADOR, { personagemId: "pj1", itemId: "ponto1" }, dados(18));
  assert.equal((mestre as any).qualidade, "maestria");
  assert.equal((mestre as any).quantidade, 2);
  assert.equal((mestre as any).restante, 0);
  assert.equal(db.achar("itens", "ponto1"), undefined);
  const itens = db.t("itens").filter((i) => i.dados.tipo === "material");
  assert.deepEqual(itens.map((i) => [i.dados.qualidade_coleta, i.quantidade]).sort(), [["bruta", 1], ["maestria", 2]]);
});

test("matéria-prima: o material se acumula; falha não rende nada", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").especializacoes = [{ id: "herb", largura: "especializacao", atributo: "SOB", grau: 2, tags: ["herbalismo"] }];
  darItem(db, "ponto1", planta(10), { local: "espolio", personagem_id: null, visivel_jogadores: true });
  await coletar(db, JOGADOR, { personagemId: "pj1", itemId: "ponto1" }, dados(15));
  await coletar(db, JOGADOR, { personagemId: "pj1", itemId: "ponto1" }, dados(15));
  const mats = db.t("itens").filter((i) => i.dados.tipo === "material");
  assert.equal(mats.length, 1);
  assert.equal(mats[0].quantidade, 2);
  const falha = await coletar(db, JOGADOR, { personagemId: "pj1", itemId: "ponto1" }, dados(2));
  assert.equal((falha as any).sucesso, false);
  assert.equal((falha as any).cd, undefined);
  assert.equal(db.achar("itens", "ponto1").dados.coleta.disponivel, 8);
});

test("desfazer: o mestre vê o histórico da ficha e desfaz uma alteração", async () => {
  const db = cenario();
  await concederPontos(db, MESTRE, "pj1", 5);
  const h = await historico(db, MESTRE, "pj1");
  assert.equal(h.length, 1);
  assert.deepEqual(h[0]!.campos, ["pontos_atributo_pendentes"]);
  assert.equal(await status(historico(db, JOGADOR, "pj1")), 403);
  assert.equal(await status(desfazer(db, JOGADOR, h[0]!.id)), 403);
  await desfazer(db, MESTRE, h[0]!.id);
  assert.equal(db.achar("personagens", "pj1").pontos_atributo_pendentes, 0);
  assert.equal((await historico(db, MESTRE, "pj1"))[0]!.revertido, false);
  assert.equal(db.t("eventos").find((e) => e.id === h[0]!.id).revertido_em, "agora");
  assert.equal(await status(desfazer(db, MESTRE, h[0]!.id)), 409);
});

test("desfazer: recusa se o campo mudou de novo, a menos que o mestre force", async () => {
  const db = cenario();
  await concederPontos(db, MESTRE, "pj1", 5);
  await concederPontos(db, MESTRE, "pj1", 2);
  const [recente, antiga] = await historico(db, MESTRE, "pj1");
  assert.equal(await status(desfazer(db, MESTRE, antiga!.id)), 409);
  await desfazer(db, MESTRE, antiga!.id, true);
  assert.equal(db.achar("personagens", "pj1").pontos_atributo_pendentes, 0);
  assert.ok(recente);
});

test("desfazer itens: equipar, perder e receber voltam ao que eram", async () => {
  const db = cenario();
  darItem(db, "elmo1", { tipo: "armadura", peca: "elmo", categoria: "leve" });
  await equipar(db, MESTRE, { personagemId: "pj1", itemId: "elmo1", slot: "elmo" });
  const [ev] = await historico(db, MESTRE, "pj1");
  await desfazer(db, MESTRE, ev!.id);
  assert.equal(db.achar("itens", "elmo1").local, "carregado");
  assert.equal(db.achar("itens", "elmo1").slot, null);

  await aplicarPenalidades(db, MESTRE, "pj1", { perdaItens: [{ id: "elmo1" }] });
  assert.equal(db.achar("itens", "elmo1").personagem_id, null);
  const perda = (await historico(db, MESTRE, "pj1")).find((e) => e.tipo === "item_alterado" && (e.depois as any)?.local === "espolio");
  await desfazer(db, MESTRE, perda!.id);
  assert.equal(db.achar("itens", "elmo1").personagem_id, "pj1");
  assert.equal(db.achar("itens", "elmo1").local, "carregado");

  const antes = JSON.parse(JSON.stringify(db.achar("itens", "elmo1")));
  await db.excluir("itens", "elmo1");
  const exclusao = (await historico(db, MESTRE, "pj1")).find((e) => e.depois === null);
  await desfazer(db, MESTRE, exclusao!.id);
  assert.deepEqual(db.achar("itens", "elmo1"), antes);
  await moverItem(db, MESTRE, "pj1", "elmo1", "guardado");
  assert.equal(db.achar("itens", "elmo1").local, "guardado");
});

test("iguais: compara JSON sem depender da ordem das chaves", () => {
  assert.equal(iguais({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }), true);
  assert.equal(iguais({ a: 1 }, { a: 2 }), false);
  assert.equal(iguais([1, 2], [2, 1]), false);
  assert.equal(iguais(null, {}), false);
});
