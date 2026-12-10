import { test } from "node:test";
import assert from "node:assert/strict";
import {
  categoriaPrecoAuto, formDeItem, formDeLoja, formDeMaterial, itemVazio, lojaVazia, materialVazio, montarItem, montarLoja, montarMaterial,
  pontoDeColeta, precoDeVenda, precoDoItem, resumoDoItem,
} from "../src/itens.ts";

test("item: preço base deduzido pelo tipo", () => {
  assert.equal(categoriaPrecoAuto({ tipo: "arma", categoriaArma: "arco_curto", categoriaArmadura: "leve" }), "arco");
  assert.equal(categoriaPrecoAuto({ tipo: "arma", categoriaArma: "haste", categoriaArmadura: "leve" }), "arma_media");
  assert.equal(categoriaPrecoAuto({ tipo: "armadura", categoriaArma: "media", categoriaArmadura: "pesada" }), "armadura_pesada");
  assert.equal(categoriaPrecoAuto({ tipo: "consumivel", categoriaArma: "media", categoriaArmadura: "leve" }), "pocao_comum");
  assert.equal(categoriaPrecoAuto({ tipo: "generico", categoriaArma: "media", categoriaArmadura: "leve" }), undefined);
});

test("item: o formulário vira os dados que o servidor espera", () => {
  const arma = montarItem({ ...itemVazio(), nome: "Espada longa", pesoKg: "2", raridade: "incomum", rank: "1" });
  assert.deepEqual(arma.erros, []);
  assert.deepEqual(arma.dados, {
    tipo: "arma", descricao: "", peso_kg: 2, raridade: "incomum", rank: 1, categoria_preco: "arma_media",
    categoria_arma: "media", tipo_dano: "cortante", qualidade: "comum", nivel: 1, melhorias: [],
  });
  const peca = montarItem({ ...itemVazio(), nome: "Elmo de ferro", tipo: "armadura", peca: "elmo", categoriaArmadura: "pesada", cobertura: "Fogo, Água, Terra" });
  assert.deepEqual({ p: peca.dados!.peca, c: peca.dados!.categoria, cob: peca.dados!.cobertura, preco: peca.dados!.categoria_preco }, { p: "elmo", c: "pesada", cob: ["fogo", "agua"], preco: "armadura_pesada" });
  const anel = montarItem({ ...itemVazio(), nome: "Anel da força", tipo: "generico", precoBase: "nenhum", bonus: [{ atributo: "FOR", valor: "2" }, { atributo: "FOR", valor: "1" }] });
  assert.deepEqual(anel.dados!.bonus_atributos, { FOR: 3 });
  assert.equal(anel.dados!.categoria_preco, undefined);
  assert.equal(montarItem({ ...itemVazio(), nome: "Escudo", tipo: "escudo" }).dados!.categoria_preco, "armadura_leve");
});

test("item: erros de validação", () => {
  const f = { ...itemVazio(), nome: "X" };
  assert.ok(montarItem({ ...f, nome: " " }).erros.length > 0);
  assert.ok(montarItem({ ...f, pesoKg: "-1" }).erros.length > 0);
  assert.ok(montarItem({ ...f, rank: "1.5" }).erros.length > 0);
  assert.ok(montarItem({ ...f, bonus: [{ atributo: "FOR", valor: "" }, { atributo: "", valor: "" }] }).erros.length > 0);
  assert.ok(montarItem({ ...f, bonus: [{ atributo: "", valor: "3" }, { atributo: "", valor: "" }] }).erros.length > 0);
});

test("abrir um item salvo devolve o mesmo formulário", () => {
  const original = { ...itemVazio(), nome: "Cota de malha", tipo: "armadura" as const, peca: "peitoral" as const, categoriaArmadura: "media" as const, rank: "2", bonus: [{ atributo: "RES" as const, valor: "1" }, { atributo: "" as const, valor: "" }] };
  const { dados } = montarItem(original);
  const volta = formDeItem("Cota de malha", dados!);
  assert.deepEqual(montarItem(volta).dados, dados);
  assert.equal(volta.precoBase, "auto");
  const semPreco = montarItem({ ...itemVazio(), nome: "Chave", tipo: "generico" }).dados!;
  assert.equal(formDeItem("Chave", semPreco).precoBase, "auto");
  const anel = montarItem({ ...itemVazio(), nome: "Anel", tipo: "escudo", precoBase: "nenhum" }).dados!;
  assert.equal(formDeItem("Anel", anel).precoBase, "nenhum");
});

test("preço de compra e de venda seguem raridade e rank", () => {
  const d = montarItem({ ...itemVazio(), nome: "Espada", raridade: "rara", rank: "2" }).dados!;
  assert.equal(precoDoItem(d, 0), Math.round(20 * 10 * 2.5)); // 500
  assert.equal(precoDeVenda(d), Math.floor(500 * 0.4)); // 200
  assert.equal(precoDoItem({ tipo: "arma", categoria_preco: "arma_media", raridade: "comum" }, 2), Math.round(20 * 2.5)); // rank da loja quando o item não define
  assert.equal(precoDoItem({ tipo: "generico", raridade: "comum" }, 0), undefined);
});

test("resumo do item para a lista", () => {
  const e = montarItem({ ...itemVazio(), nome: "Espada", pesoKg: "2" }).dados!;
  assert.equal(resumoDoItem(e), "Arma média, 1d8, dano médio 4.5. Comum, 2 kg");
  const p = montarItem({ ...itemVazio(), nome: "Montante", categoriaArma: "pesada" }).dados!;
  assert.ok(resumoDoItem(p).includes("duas mãos"));
  const a = montarItem({ ...itemVazio(), nome: "Elmo", tipo: "armadura", peca: "elmo", categoriaArmadura: "pesada", rank: "0" }).dados!;
  assert.ok(resumoDoItem(a).startsWith("Elmo pesada, defesa 1.5/1.8/0.3"));
});

test("material: dados e pontos de propriedade pela raridade", () => {
  const m = montarMaterial({ ...materialVazio(), nome: "Erva-lunar", raridade: "incomum", andar: "1", biomas: "Pântano, Floresta", tags: "Cura" });
  assert.deepEqual(m.erros, []);
  assert.deepEqual(m.dados, { categoria: "vegetal", raridade: "incomum", andar: 1, peso_kg: 0.5, biomas: ["pantano", "floresta"], tags: ["cura"], descricao: "", pontos_propriedade: 1 });
  assert.ok(montarMaterial({ ...materialVazio(), nome: "" }).erros.length > 0);
  assert.ok(montarMaterial({ ...materialVazio(), nome: "X", andar: "-1" }).erros.length > 0);
  assert.ok(montarMaterial({ ...materialVazio(), nome: "X", pesoKg: "0" }).erros.length > 0);
  assert.equal(formDeMaterial("Erva-lunar", m.dados!).biomas, "pantano, floresta");
});

test("ponto de coleta: item de espólio visível, com o que a função de coleta espera", () => {
  const linha = pontoDeColeta("c1", "mat_erva_lunar", "Erva-lunar", { categoria: "vegetal", raridade: "incomum", peso_kg: 0.1 }, 5);
  assert.equal(linha.local, "espolio");
  assert.equal(linha.personagem_id, null);
  assert.equal(linha.visivel_jogadores, true);
  assert.deepEqual(linha.dados.coleta, { material: "mat_erva_lunar", nome: "Erva-lunar", categoria: "vegetal", raridade: "incomum", disponivel: 5, peso_kg: 0.1 });
});

test("loja: estoque com nome e preço de exibição; erros de quantidade, preço e item sem preço", () => {
  const itens = { itm_espada: { tipo: "arma" as const, categoria_preco: "arma_media" as const, raridade: "comum" as const }, itm_chave: { tipo: "generico" as const } };
  const f = { ...lojaVazia(), nome: "Ferreiro", estoque: [{ ref: "itm_espada", nome: "Espada", qtd: "3", preco: "" }] };
  const ok = montarLoja(f, itens);
  assert.deepEqual(ok.erros, []);
  assert.deepEqual(ok.dados, { andar: 0, raridade_max: "rara", renovacao_dias: 7, estoque: [{ ref: "itm_espada", nome: "Espada", qtd: 3, preco: undefined, preco_exibido: 20 }] });
  const ilimitado = montarLoja({ ...f, estoque: [{ ref: "itm_espada", nome: "Espada", qtd: "", preco: "35" }] }, itens);
  assert.deepEqual(ilimitado.dados!.estoque[0], { ref: "itm_espada", nome: "Espada", qtd: null, preco: 35, preco_exibido: 35 });
  assert.ok(montarLoja({ ...f, estoque: [{ ref: "itm_espada", nome: "Espada", qtd: "x", preco: "" }] }, itens).erros.length > 0);
  assert.ok(montarLoja({ ...f, estoque: [{ ref: "itm_espada", nome: "Espada", qtd: "1", preco: "0" }] }, itens).erros.length > 0);
  assert.ok(montarLoja({ ...f, estoque: [{ ref: "itm_chave", nome: "Chave", qtd: "1", preco: "" }] }, itens).erros[0]!.includes("não tem preço"));
  assert.ok(montarLoja({ ...f, nome: "" }, itens).erros.length > 0);
  assert.ok(montarLoja({ ...f, renovacao: "0" }, itens).erros.length > 0);
  const volta = formDeLoja("Ferreiro", true, ok.dados!);
  assert.equal(volta.estoque[0]!.qtd, "3");
  assert.equal(volta.estoque[0]!.preco, "");
});

import { textoDaColeta, textoDaLoja } from "../src/itens.ts";

test("textos de coleta e de loja para o jogador", () => {
  assert.equal(textoDaColeta({ tipo: "moedas", quantidade: 40 }), "Você pegou 40 moedas.");
  assert.equal(textoDaColeta({ tipo: "espolio", item: "Ossos" }), "Você pegou Ossos.");
  assert.equal(
    textoDaColeta({ tipo: "materia_prima", sucesso: true, quantidade: 2, material: "Erva-lunar", qualidade: "maestria", critico: true, restante: 3 }),
    "Você colheu 2 de Erva-lunar (com maestria, acerto crítico). Restam 3 no ponto.",
  );
  assert.equal(textoDaColeta({ tipo: "materia_prima", sucesso: true, quantidade: 1, material: "Ferro", qualidade: "bruta", restante: 0 }), "Você colheu 1 de Ferro (bruto). O ponto se esgotou.");
  assert.ok(textoDaColeta({ tipo: "materia_prima", sucesso: false, experiente: false }).includes("Sem experiência"));
  assert.equal(textoDaColeta({ tipo: "materia_prima", sucesso: false, experiente: true }), "Você não conseguiu colher desta vez.");
  assert.equal(textoDaLoja({ acao: "comprar", item: "Espada", preco: 18, precoBase: 20, saldo: 82, negociacao: { sucesso: true } }), "Você comprou Espada por 18 moedas (preço base 20). Saldo: 82. A negociação deu certo.");
  assert.equal(textoDaLoja({ acao: "vender", item: "Espada", valor: 8, saldo: 108 }), "Você vendeu Espada por 8 moedas. Saldo: 108.");
});
