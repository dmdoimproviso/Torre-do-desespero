import { test } from "node:test";
import assert from "node:assert/strict";
import { completo, iniciar, restantes, selecionar, tocarAtributo, valorDe } from "../src/distribuicao.ts";

const valores = [12, 9, 14, 11, 10, 13, 8, 15, 11, 12, 7];

test("a bandeja começa com os 11 valores", () => {
  const e = iniciar(valores);
  assert.equal(restantes(e).length, 11);
  assert.equal(completo(e), false);
});

test("escolher um valor e tocar num atributo coloca o valor e o tira da bandeja", () => {
  let e = iniciar(valores);
  e = selecionar(e, 2);
  assert.equal(e.selecionado, 2);
  e = tocarAtributo(e, "FOR");
  assert.equal(valorDe(e, "FOR"), 14);
  assert.equal(e.selecionado, null);
  assert.equal(restantes(e).length, 10);
  assert.ok(!restantes(e).some((v) => v.indice === 2));
});

test("tocar o mesmo valor de novo desescolhe; valor já usado não pode ser escolhido", () => {
  let e = selecionar(iniciar(valores), 0);
  e = selecionar(e, 0);
  assert.equal(e.selecionado, null);
  e = tocarAtributo(selecionar(e, 0), "RES");
  assert.equal(selecionar(e, 0).selecionado, null);
});

test("tocar num atributo preenchido sem valor escolhido devolve o valor à bandeja", () => {
  let e = tocarAtributo(selecionar(iniciar(valores), 5), "AGI");
  e = tocarAtributo(e, "AGI");
  assert.equal(valorDe(e, "AGI"), undefined);
  assert.equal(restantes(e).length, 11);
  assert.equal(tocarAtributo(e, "AGI"), e); // atributo vazio sem valor escolhido: nada muda
});

test("colocar um valor num atributo ocupado troca: o anterior volta para a bandeja", () => {
  let e = tocarAtributo(selecionar(iniciar(valores), 0), "FOR");
  e = tocarAtributo(selecionar(e, 1), "FOR");
  assert.equal(valorDe(e, "FOR"), 9);
  assert.equal(restantes(e).length, 10);
  assert.ok(restantes(e).some((v) => v.indice === 0));
});

test("completo só quando todos os 11 atributos têm valor", () => {
  let e = iniciar(valores);
  const ordem = ["FOR", "RES", "FUR", "AGI", "MAN", "SOB", "VON", "CAR", "INT", "CON", "PER"] as const;
  ordem.forEach((a, i) => {
    assert.equal(completo(e), false);
    e = tocarAtributo(selecionar(e, i), a);
  });
  assert.equal(completo(e), true);
  assert.equal(restantes(e).length, 0);
});

test("o rascunho salvo é retomado; entradas inválidas ou repetidas são ignoradas", () => {
  const e = iniciar(valores, { FOR: 3, RES: 3, AGI: 99, MAN: -1, INT: 0 });
  assert.equal(valorDe(e, "FOR"), 11);
  assert.equal(valorDe(e, "RES"), undefined); // posição repetida
  assert.equal(valorDe(e, "AGI"), undefined);
  assert.equal(valorDe(e, "MAN"), undefined);
  assert.equal(valorDe(e, "INT"), 12);
  assert.equal(restantes(e).length, 9);
});
