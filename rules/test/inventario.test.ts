import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defesasConjunto, FRACAO_PECA, PECAS_ARMADURA, atributosEfetivos, pesoCarregado, situacaoDeCarga, resolverColeta, reducao, criarRng,
  ATRIBUTOS, type Atributos, type PecaEquipada,
} from "../src/index.js";

const base = Object.fromEntries(ATRIBUTOS.map((a) => [a, 10])) as Atributos;
const perto = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("armadura por peças: o conjunto completo equivale à categoria inteira", () => {
  perto(PECAS_ARMADURA.reduce((s, p) => s + FRACAO_PECA[p], 0), 1);
  const pesada: PecaEquipada[] = PECAS_ARMADURA.map((peca) => ({ peca, categoria: "pesada", rank: 0 }));
  const c = defesasConjunto(pesada);
  perto(c.defesas.RF, 10);
  perto(c.defesas.RP, 12);
  perto(c.defesas.RM, 2);
  assert.equal(c.limiteModAGI, 0);
});

test("categorias misturadas somam por peça; o limite de AGI vem do peitoral", () => {
  const mista: PecaEquipada[] = [
    { peca: "peitoral", categoria: "pesada", rank: 0 },
    { peca: "calcas", categoria: "leve", rank: 0 },
    { peca: "botas", categoria: "leve", rank: 0 },
  ];
  const c = defesasConjunto(mista);
  perto(c.defesas.RP, 12 * 0.4 + 4 * 0.2 + 4 * 0.15);
  assert.equal(c.limiteModAGI, 0);
  assert.equal(defesasConjunto([{ peca: "elmo", categoria: "pesada", rank: 0 }]).limiteModAGI, Infinity);
  assert.equal(defesasConjunto([]).defesas.RF, 0);
});

test("rank, escudo e cobertura elemental (até 2 elementos)", () => {
  const rank1: PecaEquipada[] = PECAS_ARMADURA.map((peca) => ({ peca, categoria: "media", rank: 1 }));
  perto(defesasConjunto(rank1).defesas.RF, 12);
  perto(defesasConjunto(rank1, { rank: 1 }).defesas.RF, 18);
  perto(defesasConjunto([{ peca: "peitoral", categoria: "leve", rank: 0 }], {}).defesas.RP, 4 * 0.4 + 3);
  const cob = defesasConjunto([
    { peca: "elmo", categoria: "magica", rank: 0, cobertura: ["fogo", "agua"] },
    { peca: "peitoral", categoria: "magica", rank: 0, cobertura: ["terra"] },
  ]);
  assert.deepEqual(cob.defesas.cobertura, ["fogo", "agua"]);
  perto(reducao(defesasConjunto(PECAS_ARMADURA.map((peca) => ({ peca, categoria: "pesada" as const, rank: 0 }))).defesas.RP, 0),
        reducao(defesasConjunto(PECAS_ARMADURA.map((peca) => ({ peca, categoria: "pesada" as const, rank: 2 }))).defesas.RP, 2));
});

test("carga: mochila e equipamento contam; guardado não; moedas pesam 1 kg por 100", () => {
  const itens = [
    { peso_kg: 5, quantidade: 1, local: "equipado" },
    { peso_kg: 0.5, quantidade: 4, local: "carregado" },
    { peso_kg: 50, quantidade: 1, local: "guardado" },
  ];
  assert.equal(pesoCarregado(itens, 150), 8.5);
  const s = situacaoDeCarga(8.5, 10);
  assert.equal(s.maxKg, 60);
  assert.equal(s.sobrecarregado, false);
  assert.equal(situacaoDeCarga(45, 10).sobrecarregado, true);
  assert.equal(situacaoDeCarga(61, 10).excede, true);
});

test("modificadores de atributo: buffs, debuffs, expiração e piso", () => {
  const mods = [
    { id: "m1", nome: "Bênção", tipo: "buff" as const, efeitos: [{ atributo: "FOR" as const, valor: 4 }] },
    { id: "m2", nome: "Veneno", tipo: "debuff" as const, efeitos: [{ atributo: "RES" as const, valor: -3 }], ate_s: 1000 },
    { id: "m3", nome: "Maldição", tipo: "debuff" as const, efeitos: [{ atributo: "INT" as const, valor: -50 }] },
  ];
  const e = atributosEfetivos(base, mods, 500);
  assert.equal(e.FOR, 14);
  assert.equal(e.RES, 7);
  assert.equal(e.INT, 1);
  assert.equal(atributosEfetivos(base, mods, 2000).RES, 10);
  assert.equal(atributosEfetivos(base, mods).RES, 7);
  assert.equal(base.FOR, 10);
});

test("coleta de matéria-prima: experiência no ofício muda quantidade e qualidade", () => {
  const rolar = (d: number) => () => (d - 0.5) / 20;
  const exp = resolverColeta(rolar(15), { bonus: 4, raridade: "incomum", experiente: true });
  assert.equal(exp.cd, 15);
  assert.equal(exp.sucesso, true);
  assert.equal(exp.quantidade, 1);
  assert.equal(exp.qualidade, "maestria");
  assert.equal(resolverColeta(rolar(18), { bonus: 4, raridade: "incomum", experiente: true }).quantidade, 2);
  assert.equal(resolverColeta(rolar(20), { bonus: 4, raridade: "incomum", experiente: true }).quantidade, 3);
  const novato = resolverColeta(rolar(20), { bonus: 4, raridade: "incomum", experiente: false });
  assert.equal(novato.quantidade, 1);
  assert.equal(novato.qualidade, "bruta");
  const falha = resolverColeta(rolar(3), { bonus: 4, raridade: "incomum", experiente: true });
  assert.equal(falha.sucesso, false);
  assert.equal(falha.quantidade, 0);
  assert.equal(resolverColeta(rolar(10), { bonus: 0, raridade: "comum", experiente: false }).cd, 10);
  assert.ok(resolverColeta(criarRng(2), { bonus: 0, raridade: "rara", modReferencia: 3, experiente: true }).cd === 23);
});
