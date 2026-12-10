import { test } from "node:test";
import assert from "node:assert/strict";
import { EXEMPLOS, conferirFormula, descreverGrupo, linhaDaMesa, montarModelo, montarPedido } from "../src/dados.ts";

test("todos os exemplos da tela são fórmulas válidas", () => {
  for (const e of EXEMPLOS) assert.equal(conferirFormula(e.formula).ok, true, e.formula);
});

test("conferir fórmula: sintaxe e variáveis conhecidas", () => {
  assert.equal(conferirFormula("d20+@modFOR+@esp").ok, true);
  assert.equal(conferirFormula("2d").ok, false);
  assert.equal(conferirFormula("d20+@sorte").erro, "Variável desconhecida: @sorte.");
});

test("pedido ao servidor: fórmula, teste e modelo", () => {
  const f = { aba: "formula" as const, formula: " 2d6+3 ", atributo: "", dificuldade: "", modelo: "", rotulo: "", soMestre: false };
  assert.deepEqual(montarPedido("c1", f).corpo, { campanha_id: "c1", tipo: "formula", visibilidade: "publico", formula: "2d6+3" });
  assert.deepEqual(montarPedido("c1", { ...f, soMestre: true, rotulo: "Dano" }).corpo, { campanha_id: "c1", tipo: "formula", visibilidade: "mestre", rotulo: "Dano", formula: "2d6+3" });
  assert.deepEqual(montarPedido("c1", { ...f, aba: "teste", atributo: "FOR", dificuldade: "media" }).corpo, { campanha_id: "c1", tipo: "teste", visibilidade: "publico", atributo: "FOR", dificuldade: "media" });
  assert.deepEqual(montarPedido("c1", { ...f, aba: "modelo", modelo: "rol_sorte" }).corpo, { campanha_id: "c1", tipo: "modelo", visibilidade: "publico", modelo: "rol_sorte" });
  assert.ok(montarPedido("c1", { ...f, formula: "2d" }).erros.length > 0);
  assert.ok(montarPedido("c1", { ...f, aba: "teste" }).erros.length > 0);
  assert.ok(montarPedido("c1", { ...f, aba: "modelo" }).erros.length > 0);
});

test("pedido do mestre: personagem, CD, modo, bônus e contexto", () => {
  const f = { aba: "teste" as const, formula: "", atributo: "PER", dificuldade: "", modelo: "", rotulo: "", soMestre: true, mestre: { personagemId: "pj1", cd: "18", modo: "vantagem" as const, bonus: "−2", tags: "Escuridão, Armadilha" } };
  assert.deepEqual(montarPedido("c1", f).corpo, {
    campanha_id: "c1", tipo: "teste", visibilidade: "mestre", atributo: "PER", personagem_id: "pj1", cd: 18, modo: "vantagem", bonus_extra: -2, tags_extra: ["escuridao", "armadilha"],
  });
  assert.equal(montarPedido("c1", { ...f, mestre: { ...f.mestre, modo: "normal", cd: "", bonus: "", tags: "" } }).corpo!.cd, undefined);
  assert.ok(montarPedido("c1", { ...f, mestre: { ...f.mestre, cd: "0" } }).erros.length > 0);
  assert.ok(montarPedido("c1", { ...f, mestre: { ...f.mestre, bonus: "1,5" } }).erros.length > 0);
});

test("modelo de rolagem do mestre", () => {
  const ok = montarModelo({ nome: "Teste de sorte", formula: " d20+@modSOB+@esp ", descricao: "", tags: "Sorte, Azar", publico: true });
  assert.deepEqual(ok.dados, { formula: "d20+@modSOB+@esp", descricao: "", tags: ["sorte", "azar"] });
  assert.ok(montarModelo({ nome: "", formula: "d20", descricao: "", tags: "", publico: true }).erros.length > 0);
  assert.ok(montarModelo({ nome: "X", formula: "d20+@x", descricao: "", tags: "", publico: true }).erros.length > 0);
});

test("grupo de dados em texto: descartados entre parênteses, explosões e sucessos", () => {
  assert.equal(descreverGrupo({ notacao: "4d6dl1", total: 14, dados: [{ valor: 3, descartado: false }, { valor: 1, descartado: true }, { valor: 6, descartado: false }, { valor: 5, descartado: false }] }), "[3, (1), 6, 5]");
  assert.equal(descreverGrupo({ notacao: "1d6!", total: 8, dados: [{ valor: 6, descartado: false }, { valor: 2, descartado: false, explodiu: true }] }), "[6, 2!]");
  assert.equal(descreverGrupo({ notacao: "5d6>=5", total: 3, sucessos: 3, dados: [{ valor: 5, descartado: false }, { valor: 6, descartado: false }, { valor: 5, descartado: false }] }), "5, 6, 5 → 3 sucessos");
});

const formulaEv = (extra: object = {}) => ({
  tipo: "rolagem",
  dados: { tipo: "formula", autor: "Aria", personagemNome: "Aria", rotulo: "2d6+3", formula: "2d6+3", oculta: false, resultado: { lista: false, total: 12, repeticoes: [{ total: 12, grupos: [{ notacao: "2d6", total: 9, dados: [{ valor: 4, descartado: false }, { valor: 5, descartado: false }] }] }] }, ...extra },
});

test("feed da mesa: fórmula, lista, modelo com rótulo, rolagem oculta e chat", () => {
  assert.equal(linhaDaMesa(formulaEv()), "Aria rolou 2d6+3: [4, 5] = 12.");
  assert.equal(linhaDaMesa(formulaEv({ rotulo: "Dano da espada" })), "Aria rolou Dano da espada (2d6+3): [4, 5] = 12.");
  assert.equal(linhaDaMesa(formulaEv({ oculta: true })), "Aria rolou 2d6+3: [4, 5] = 12 (oculta: só o mestre vê).");
  assert.equal(linhaDaMesa(formulaEv({ autor: "Mestre" })), "Mestre (por Aria) rolou 2d6+3: [4, 5] = 12.");
  const lista = formulaEv({ formula: "11#5d4dl1", rotulo: "11#5d4dl1", resultado: { lista: true, total: 12, repeticoes: [{ total: 12, grupos: [] }, { total: 9, grupos: [] }, { total: 14, grupos: [] }] } });
  assert.equal(linhaDaMesa(lista), "Aria rolou 11#5d4dl1: 12, 9, 14.");
  assert.equal(linhaDaMesa({ tipo: "rolagem", dados: { tipo: "formula", autor: "Aria", rotulo: "3+4", formula: "3+4", resultado: { lista: false, total: 7, repeticoes: [{ total: 7, grupos: [] }] } } }), "Aria rolou 3+4: 7.");
  assert.equal(linhaDaMesa({ tipo: "chat", dados: { autor: "Aria", texto: "Vou pela esquerda." } }), "Aria: Vou pela esquerda.");
  assert.equal(linhaDaMesa({ tipo: "ataque", dados: {} }), null);
});

test("feed da mesa: teste com conta aberta, CD, crítico, vantagem e sem CD", () => {
  const teste = (t: object, extra: object = {}) => ({ tipo: "rolagem", dados: { tipo: "teste", autor: "Aria", personagemNome: "Aria", rotulo: "Teste de Força", oculta: false, teste: { modo: "normal", dados: [12], dado: 12, componentes: [{ nome: "Mod Força", valor: 2 }, { nome: "Maestria", valor: 2 }], total: 16, natural20: false, ...t }, ...extra } });
  assert.equal(linhaDaMesa(teste({ cd: 15, sucesso: true, critico: false }, { dificuldade: "Média" })), "Aria, Teste de Força: d20 12 + 2 Mod Força + 2 Maestria = 16 contra CD 15 (Média): sucesso.");
  assert.ok(linhaDaMesa(teste({ cd: 15, sucesso: true, critico: true }))!.endsWith("sucesso crítico."));
  assert.ok(linhaDaMesa(teste({ cd: 20, sucesso: false }))!.endsWith("fracasso."));
  assert.equal(linhaDaMesa(teste({}))!, "Aria, Teste de Força: d20 12 + 2 Mod Força + 2 Maestria = 16.");
  assert.ok(linhaDaMesa(teste({ natural20: true, dado: 20, total: 24 }))!.includes("(20 natural)"));
  assert.ok(linhaDaMesa(teste({ modo: "vantagem", dados: [4, 12], dado: 12 }))!.includes("d20 12 (4 e 12, vantagem)"));
  assert.ok(linhaDaMesa(teste({ componentes: [{ nome: "Mod Força", valor: -3 }], total: 9, dado: 12 }))!.includes("− 3 Mod Força"));
});
