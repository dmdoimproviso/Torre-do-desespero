import { test } from "node:test";
import assert from "node:assert/strict";
import { bonusDeItens, cargaDe, defesaTotal, linhasDeSlots, ocupantes, slotsPossiveis } from "../src/mochila.ts";
import { FAIXAS, linhaDoEvento } from "../src/combate.ts";
import type { ItemFicha } from "../src/api.ts";
import { ATRIBUTOS } from "../src/regras/index.js";
import type { Atributos } from "../src/regras/index.js";

const item = (id: string, dados: Record<string, unknown>, extra: Partial<ItemFicha> = {}): ItemFicha =>
  ({ id, nome: id, local: "carregado", slot: null, quantidade: 1, peso_kg: 1, dados, ...extra });
const atributos = Object.fromEntries(ATRIBUTOS.map((a) => [a, 10])) as Atributos;

test("espaços possíveis de cada tipo de item", () => {
  assert.deepEqual(slotsPossiveis(item("a", { tipo: "armadura", peca: "botas" })), ["botas"]);
  assert.deepEqual(slotsPossiveis(item("b", { tipo: "arma" })), ["arma_principal", "arma_adicional"]);
  assert.deepEqual(slotsPossiveis(item("c", { tipo: "escudo" })), ["escudo"]);
  assert.deepEqual(slotsPossiveis(item("d", { tipo: "material" })), []);
});

test("as linhas da tela têm uma vaga por espaço; armas adicionais têm duas", () => {
  const itens = [
    item("elmo", { tipo: "armadura", peca: "elmo" }, { local: "equipado", slot: "elmo" }),
    item("a1", { tipo: "arma" }, { local: "equipado", slot: "arma_adicional" }),
  ];
  const linhas = linhasDeSlots(itens);
  assert.equal(linhas.length, 9);
  assert.equal(linhas.filter((l) => l.slot.id === "arma_adicional").length, 2);
  assert.equal(linhas.find((l) => l.chave === "elmo:0")!.item!.id, "elmo");
  assert.equal(linhas.find((l) => l.chave === "arma_adicional:0")!.item!.id, "a1");
  assert.equal(linhas.find((l) => l.chave === "arma_adicional:1")!.item, null);
  assert.equal(ocupantes(itens, "peitoral").length, 0);
});

test("defesa total soma as peças equipadas; o peitoral define o limite de AGI", () => {
  const itens = [
    item("p", { tipo: "armadura", peca: "peitoral", categoria: "pesada" }, { local: "equipado", slot: "peitoral" }),
    item("c", { tipo: "armadura", peca: "calcas", categoria: "leve" }, { local: "equipado", slot: "calcas" }),
    item("na-mochila", { tipo: "armadura", peca: "elmo", categoria: "pesada" }),
  ];
  const d = defesaTotal(itens);
  assert.ok(Math.abs(d.RP - (12 * 0.4 + 4 * 0.2)) < 1e-9);
  assert.equal(d.limiteModAGI, 0);
  assert.equal(defesaTotal([]).limiteModAGI, null);
});

test("carga: equipado, mochila e moedas contam; guardado não; bônus de FOR de itens aumenta o máximo", () => {
  const itens = [
    item("e", {}, { local: "equipado", peso_kg: 5 }),
    item("m", {}, { peso_kg: 20 }),
    item("g", {}, { local: "guardado", peso_kg: 50 }),
  ];
  const c = cargaDe(itens, 100, atributos, []);
  assert.equal(c.pesoKg, 26);
  assert.equal(c.maxKg, 60);
  assert.equal(c.sobrecarregado, false);
  const anel = item("anel", { bonus_atributos: { FOR: 2 } }, { local: "equipado", peso_kg: 0 });
  assert.equal(cargaDe([anel], 0, atributos, []).maxKg, 72);
  assert.equal(bonusDeItens([anel, item("fora", { bonus_atributos: { FOR: 9 } })]).length, 1);
  assert.equal(cargaDe([item("pedra", {}, { peso_kg: 45 })], 0, atributos, []).sobrecarregado, true);
});

test("registro do combate: uma linha legível por evento público", () => {
  assert.equal(linhaDoEvento({ tipo: "combate_iniciado", dados: {} }), "O combate começou.");
  assert.equal(linhaDoEvento({ tipo: "turno", dados: { de: "Aria", rodada: 2, dano_continuo: 3 } }), "Vez de Aria, rodada 2. 3 de dano contínuo.");
  assert.equal(linhaDoEvento({ tipo: "turno", dados: { de: "Goblin", rodada: 1, dano_continuo: 0 } }), "Vez de Goblin, rodada 1.");
  assert.equal(
    linhaDoEvento({ tipo: "ataque", dados: { ator: "Aria", arma: "mão limpa", alvo: "Goblin", acertou: true, critico: true, dano: 12, derrotado: false, condicoes: [] } }),
    "Aria atacou Goblin (mão limpa): crítico, 12 de dano.",
  );
  assert.equal(
    linhaDoEvento({ tipo: "ataque", dados: { ator: "Goblin", arma: "mão limpa", alvo: "Aria", acertou: false, dano: 0, condicoes: [] } }),
    "Goblin atacou Aria (mão limpa): errou.",
  );
  assert.equal(
    linhaDoEvento({ tipo: "acao", dados: { ator: "Aria", habilidade: "Esfera de Fogo", alvos: [
      { nome: "Goblin #1", acertou: true, dano: 6, derrotado: true, condicoes: ["queimado"] },
      { nome: "Goblin #2", acertou: false, dano: 0, condicoes: [] },
    ] } }),
    "Aria usou Esfera de Fogo: Goblin #1, 6 de dano, queimado, derrotado; Goblin #2, errou.",
  );
  assert.equal(linhaDoEvento({ tipo: "acao_detalhe", dados: {} }), null);
  assert.equal(FAIXAS.quase_morto, "Quase morto");
});
