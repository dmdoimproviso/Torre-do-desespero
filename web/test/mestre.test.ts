import { test } from "node:test";
import assert from "node:assert/strict";
import { PENALIDADES_VAZIAS, diferencaDeAtributos, horasParaSegundos, linhasDeMods, montarCorpoDePenalidades, resumoDaAlteracao, sinal } from "../src/mestre.ts";

test("sinal usa o menos tipográfico", () => {
  assert.equal(sinal(5), "+5");
  assert.equal(sinal(0), "+0");
  assert.equal(sinal(-3), "−3");
});

test("diferença de atributos mostra só o que mudou", () => {
  const d = diferencaDeAtributos({ FOR: 10, RES: 10, INT: 14 }, { FOR: 14, RES: 7, INT: 14 });
  assert.deepEqual(d, [{ atributo: "FOR", antes: 10, depois: 14 }, { atributo: "RES", antes: 10, depois: 7 }]);
});

test("mudança de andar: modificador antes e depois de cada atributo", () => {
  const linhas = linhasDeMods({ FOR: [5, 0], INT: [2, -3], AGI: [0, -5] });
  assert.deepEqual(linhas, ["FOR +5 → +0", "AGI +0 → −5", "INT +2 → −3"]);
});

test("histórico: frases para ficha e para itens", () => {
  assert.equal(resumoDaAlteracao({ id: 1, tipo: "ficha_alterada", antes: { pontos_atributo_pendentes: 0 }, depois: { pontos_atributo_pendentes: 5 } }), "Pontos de atributo: 0 → 5");
  assert.equal(resumoDaAlteracao({ id: 2, tipo: "ficha_alterada", antes: { moedas: 100, tracos: [] }, depois: { moedas: 80, tracos: [{}] } }), "Moedas: 100 → 80; Traços: nenhum → 1 item");
  assert.equal(
    resumoDaAlteracao({ id: 3, tipo: "ficha_alterada", antes: { atributos: { FOR: 10, RES: 10 } }, depois: { atributos: { FOR: 13, RES: 10 } } }),
    "Atributos: FOR 10 → 13",
  );
  assert.equal(resumoDaAlteracao({ id: 4, tipo: "item_alterado", antes: null, depois: { nome: "Elmo" } }), "Item recebido: Elmo");
  assert.equal(resumoDaAlteracao({ id: 5, tipo: "item_alterado", antes: { nome: "Elmo" }, depois: null }), "Item removido: Elmo");
  assert.equal(
    resumoDaAlteracao({ id: 6, tipo: "item_alterado", antes: { nome: "Elmo", personagem_id: "a", local: "carregado", slot: null, quantidade: 1 }, depois: { nome: "Elmo", personagem_id: "a", local: "equipado", slot: "elmo", quantidade: 1 } }),
    "Item Elmo: mochila → equipado, espaço elmo",
  );
  assert.equal(
    resumoDaAlteracao({ id: 7, tipo: "item_alterado", antes: { nome: "Lâmina", personagem_id: "a", local: "equipado", slot: "arma_principal", quantidade: 1 }, depois: { nome: "Lâmina", personagem_id: null, local: "espolio", slot: null, quantidade: 1 } }),
    "Item Lâmina: foi para o espólio",
  );
});

test("duração do modificador em horas vira segundos", () => {
  assert.equal(horasParaSegundos("2"), 7200);
  assert.equal(horasParaSegundos("0,5"), 1800);
  assert.equal(horasParaSegundos(""), undefined);
  assert.equal(horasParaSegundos("abc"), undefined);
  assert.equal(horasParaSegundos("-1"), undefined);
});

test("penalidades: o formulário vira o corpo da função e os erros aparecem", () => {
  assert.deepEqual(montarCorpoDePenalidades(PENALIDADES_VAZIAS).erros, ["Escolha ao menos uma penalidade."]);
  const ok = montarCorpoDePenalidades({
    ...PENALIDADES_VAZIAS, desespero: "12", tracoNome: " Tremor ", tracoDescricao: "Somático", tracoAtributo: "MAN", tracoValor: "-2",
    moedas: "20", itens: ["i1", "i2"], habilidade: "ph1", habilidadeAte: "ritual",
  });
  assert.deepEqual(ok.erros, []);
  assert.deepEqual(ok.corpo, {
    desespero: 12, traco: { nome: "Tremor", descricao: "Somático", modificadores: [{ atributo: "MAN", valor: -2 }] },
    perda_moedas: 20, perda_itens: [{ id: "i1" }, { id: "i2" }], bloquear_habilidade: { id: "ph1", ate: "ritual" },
  });
  const sem = montarCorpoDePenalidades({ ...PENALIDADES_VAZIAS, tracoNome: "Medo", tracoDescricao: "Psicológico" });
  assert.deepEqual((sem.corpo.traco as { modificadores: unknown[] }).modificadores, []);
  assert.equal(montarCorpoDePenalidades({ ...PENALIDADES_VAZIAS, desespero: "150" }).erros.length, 1);
  assert.equal(montarCorpoDePenalidades({ ...PENALIDADES_VAZIAS, moedas: "2,5" }).erros.length, 1);
  assert.equal(montarCorpoDePenalidades({ ...PENALIDADES_VAZIAS, habilidade: "ph1" }).erros[0], "Diga o que desbloqueia a habilidade.");
  assert.equal(montarCorpoDePenalidades({ ...PENALIDADES_VAZIAS, tracoNome: "X", tracoAtributo: "FOR" }).erros.length, 1);
});
