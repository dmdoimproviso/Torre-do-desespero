import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mod, chanceSucesso, faixaChance, chanceCritico, resolverTeste, cdRelativa, criarRng,
  rolarAtributosIniciais, distribuirAtributos, ATRIBUTOS, vidaMaxima, manaMaxima, fatorPorte,
  deslocamento, esquiva, statusDerivados, ordenarIniciativa, sobrecarregado,
  type Atributos,
} from "../src/index.js";

const media = Object.fromEntries(ATRIBUTOS.map((a) => [a, 11])) as Atributos;

test("modificador por andar (exemplos da torre)", () => {
  assert.equal(mod(20, 0), 5);
  assert.equal(mod(20, 1), 0);
  assert.equal(mod(30, 1), 5);
  assert.equal(mod(30, 0), 10);
  assert.equal(mod(10, 3), -15);
});

test("chance de sucesso, faixas e crítico", () => {
  assert.equal(chanceSucesso(0, 11), 0.5);
  assert.equal(faixaChance(10, 11), "garantido");
  assert.equal(faixaChance(-1, 10) , "disputado");
  assert.equal(faixaChance(-15, 10), "impossivel");
  assert.equal(chanceSucesso(0, 11, "vantagem"), 0.75);
  assert.equal(chanceSucesso(0, 11, "desvantagem"), 0.25);
  assert.equal(chanceCritico(0, 10), 0.05);
  assert.equal(chanceCritico(10, 5), 0.05); // garantido ainda crita
  assert.equal(chanceCritico(0, 21), 0); // impossível não crita
  assert.ok(Math.abs(chanceCritico(0, 10, "vantagem") - 0.0975) < 1e-9);
  assert.ok(Math.abs(chanceCritico(0, 10, "desvantagem") - 0.0025) < 1e-9);
  assert.equal(chanceCritico(0, 10, "normal", 19), 0.1);
});

test("resolverTeste: crítico só com 20 que passa; 1 natural sem efeito especial", () => {
  const rngFixo = (v: number) => () => (v - 0.5) / 20; // d20 = v
  assert.equal(resolverTeste(rngFixo(20), 0, 20).critico, true);
  assert.equal(resolverTeste(rngFixo(20), 0, 21).critico, false);
  assert.equal(resolverTeste(rngFixo(20), 0, 21).sucesso, false);
  assert.equal(resolverTeste(rngFixo(1), 10, 11).sucesso, true); // mod alto garante
  assert.equal(cdRelativa(1, 3), 18);
});

test("status derivados com atributos médios (11)", () => {
  assert.equal(vidaMaxima(media, 70), 43);
  assert.equal(manaMaxima(media), 22);
  assert.equal(fatorPorte(40), 0.9);
  assert.equal(fatorPorte(300), 1.3);
  const s = statusDerivados({ atributos: media, pesoKg: 70, andar: 0 });
  assert.equal(s.vidaMax, 43);
  assert.equal(s.esquiva, 10);
  assert.equal(s.cargaMaxKg, 66);
  assert.equal(sobrecarregado(45, 11), true);
});

test("deslocamento e esquiva", () => {
  assert.equal(deslocamento(0), 9);
  assert.equal(deslocamento(10), 24);
  assert.equal(deslocamento(30), 30);
  assert.equal(deslocamento(-15), 3);
  assert.equal(deslocamento(2, "grande"), 14.4);
  assert.equal(esquiva(5, 2), 12);
});

test("iniciativa: desempate por PER", () => {
  const o = ordenarIniciativa([{ id: "a", ini: 12, per: 10 }, { id: "b", ini: 12, per: 14 }, { id: "c", ini: 15, per: 1 }], criarRng(1));
  assert.deepEqual(o.map((p) => p.id), ["c", "b", "a"]);
});

test("rolagem inicial: 11 valores de 4 a 16, média perto de 11,2", () => {
  const rng = criarRng(42);
  const todos: number[] = [];
  for (let i = 0; i < 2000; i++) for (const r of rolarAtributosIniciais(rng)) todos.push(r.valor);
  assert.equal(rolarAtributosIniciais(rng).length, 11);
  assert.ok(Math.min(...todos) >= 4 && Math.max(...todos) <= 16);
  const m = todos.reduce((a, b) => a + b, 0) / todos.length;
  assert.ok(Math.abs(m - 11.23) < 0.1, `média ${m}`);
  const valores = rolarAtributosIniciais(rng).map((r) => r.valor);
  const attrs = distribuirAtributos(valores, ATRIBUTOS);
  assert.equal(Object.keys(attrs).length, 11);
  assert.throws(() => distribuirAtributos(valores, ["FOR", "FOR", ...ATRIBUTOS.slice(2)]));
});
