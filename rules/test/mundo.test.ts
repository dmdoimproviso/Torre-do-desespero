import { test } from "node:test";
import assert from "node:assert/strict";
import {
  manaPorTurno, meditar, regenerarFora, estaFerido, tratarFerido,
  MODOS_PADRAO, definirModo, avancarTurno, periodoDoDia, indiceDoDia, cruzouAmanhecer, visaoDoRelogio, type Relogio,
  marcasParaNivel, marcasEstudo, adicionarMarcas, maestria, nivelPersonagem, validarDistribuicaoObjetivo,
  pontosEspecializacao, custoEspecializacao, validarEspecializacoes, bonusEspecializacao, bonusTotalTeste, grauMaximoPorNivel,
  precoItem, precoMaterial, precoServico, precoVenda, aplicarNegociacao, comprar, pesoMoedasKg, MOEDAS_INICIAIS,
  escalarMonstro, faixaInstabilidade, tipoDeMorte, penalidadesPorMortes, estadoAoRenascer, poderDeEncontro,
  ATRIBUTOS, type Atributos,
} from "../src/index.js";

test("regeneração em combate", () => {
  assert.equal(manaPorTurno(22, 0), 1);
  assert.equal(manaPorTurno(100, 0), 4);
  assert.equal(manaPorTurno(100, 10), 9);
  assert.equal(manaPorTurno(20, 30), 3); // teto de 15% do máximo
  assert.equal(meditar(40, 2), 8);
});

test("regeneração fora de combate: sono de 8 h, ferido e suprimentos", () => {
  const ini = { vida: 20, mana: 0, restoVida: 0, restoMana: 0 };
  const dormiu = regenerarFora(ini, { vidaMax: 40, manaMax: 22, modRES: 0, modVON: 0, horas: 8, qualidade: "sono" });
  assert.equal(dormiu.vida, 39); // 20 + 19,2
  assert.equal(dormiu.mana, 22);
  const ferido = regenerarFora({ vida: 5, mana: 0, restoVida: 0, restoMana: 0 }, { vidaMax: 40, manaMax: 22, modRES: 0, modVON: 0, horas: 1, qualidade: "parado" });
  assert.equal(estaFerido(5, 40), true);
  assert.equal(ferido.vida, 5);
  assert.ok(Math.abs(ferido.restoVida - 0.8) < 1e-9);
  const sem = regenerarFora(ini, { vidaMax: 40, manaMax: 22, modRES: 0, modVON: 0, horas: 8, qualidade: "sono", semSuprimentos: true });
  assert.equal(sem.vida, 20);
  assert.equal(tratarFerido(5, 40), 9);
  // bônus de itens limitado a +50%
  const a = regenerarFora(ini, { vidaMax: 100, manaMax: 10, modRES: 0, modVON: 0, horas: 1, qualidade: "parado", bonusVida: 9 });
  const b = regenerarFora(ini, { vidaMax: 100, manaMax: 10, modRES: 0, modVON: 0, horas: 1, qualidade: "parado", bonusVida: 0.5 });
  assert.equal(a.vida, b.vida);
});

const relogio = (p: Partial<Relogio> = {}): Relogio => ({ relogioS: 0, modo: "exploracao", sPorTurno: 600, visibilidade: "visivel", visivelPara: [], ...p });

test("relógio: modos, avanço, período e amanhecer", () => {
  let r = definirModo(relogio(), MODOS_PADRAO.combate_rapido!);
  assert.equal(r.sPorTurno, 6);
  r = avancarTurno(r, 10);
  assert.equal(r.relogioS, 60);
  assert.throws(() => definirModo(r, MODOS_PADRAO.combate_rapido!, 60));
  assert.equal(periodoDoDia(7 * 3600), "manha");
  assert.equal(periodoDoDia(23 * 3600), "noite");
  assert.equal(indiceDoDia(5 * 3600), -1);
  assert.equal(cruzouAmanhecer(5 * 3600, 7 * 3600), true);
  assert.equal(cruzouAmanhecer(7 * 3600, 9 * 3600), false);
});

test("visibilidade do tempo: oculto não envia a hora ao jogador", () => {
  const r = relogio({ relogioS: 36000, visibilidade: "oculta", visivelPara: ["pj_02"] });
  assert.deepEqual(visaoDoRelogio(r, "jogador", "pj_01"), {});
  assert.equal(visaoDoRelogio(r, "jogador", "pj_02").exato?.relogioS, 36000);
  assert.equal(visaoDoRelogio(r, "mestre", "gm").exato?.relogioS, 36000);
  const aprox = visaoDoRelogio({ ...r, visibilidade: "aproximada", visivelPara: [] }, "jogador", "pj_01");
  assert.equal(aprox.exato, undefined);
  assert.equal(aprox.periodo, "manha");
});

test("habilidades: marcas de uso e estudo", () => {
  assert.equal(marcasParaNivel(3), 30);
  assert.equal(marcasEstudo(0), 3);
  assert.equal(marcasEstudo(5), 5);
  let p = { nivel: 1, marcas: 0, marcasEstudoNivel: 0 };
  p = adicionarMarcas(p, 100, "estudo"); // teto de 50% do nível 1 = 5
  assert.deepEqual(p, { nivel: 1, marcas: 5, marcasEstudoNivel: 5 });
  p = adicionarMarcas(p, 5, "uso");
  assert.equal(p.nivel, 2);
  assert.equal(p.marcasEstudoNivel, 0);
  p = adicionarMarcas(p, 1000, "uso");
  assert.equal(p.nivel, 5);
});

test("nível, maestria e objetivos", () => {
  assert.equal(nivelPersonagem(0), 1);
  assert.equal(maestria(1), 2);
  assert.equal(maestria(5), 3);
  assert.equal(maestria(9), 4);
  assert.deepEqual(validarDistribuicaoObjetivo("maior", { FOR: 2, AGI: 1 }), []);
  assert.ok(validarDistribuicaoObjetivo("maior", { FOR: 3 }).length > 0);
  assert.ok(validarDistribuicaoObjetivo("epico", { FOR: 2, AGI: 2 }).length > 0);
  assert.deepEqual(validarDistribuicaoObjetivo("epico", { FOR: 3, AGI: 2 }), []);
});

test("especializações: custo, pré-requisitos e bônus mais específico", () => {
  assert.equal(pontosEspecializacao(1), 6);
  assert.equal(pontosEspecializacao(3), 10);
  assert.equal(custoEspecializacao("foco", 6), 9);
  assert.equal(grauMaximoPorNivel(5), 4);
  const lista = [
    { id: "d", largura: "dominio" as const, atributo: "MAN" as const, grau: 2 },
    { id: "e", largura: "especializacao" as const, atributo: "MAN" as const, grau: 4, pai: "d" },
    { id: "f", largura: "foco" as const, atributo: "MAN" as const, grau: 6, pai: "e" },
  ];
  assert.deepEqual(validarEspecializacoes(lista, 10), []);
  assert.ok(validarEspecializacoes(lista, 3).length > 0);
  assert.equal(bonusEspecializacao(lista, 10), 6); // só o mais específico
  assert.equal(bonusEspecializacao(lista.slice(0, 2), 10), 4);
  assert.equal(bonusEspecializacao(lista, 3), 2); // teto do nível
  assert.equal(bonusTotalTeste(6, 5), 8);
  assert.ok(validarEspecializacoes([{ id: "f", largura: "foco", atributo: "MAN", grau: 2 }], 1).some((e) => e.includes("pai")));
});

test("economia: preços por rank, venda, negociação e compra inicial", () => {
  assert.equal(MOEDAS_INICIAIS, 100);
  const kit = precoItem("arma_media", "comum", 0) + precoItem("armadura_leve", "comum", 0) + 10 * precoItem("pocao_comum", "comum", 0);
  assert.equal(kit, 100);
  assert.equal(precoItem("arma_media", "rara", 2), Math.round(20 * 10 * 2.5));
  assert.equal(precoMaterial("rara", 1), Math.round(25 * 1.75));
  assert.equal(precoServico("estalagem", 0), 5);
  assert.equal(precoVenda(100), 40);
  assert.equal(aplicarNegociacao(100, "compra", true), 90);
  assert.equal(aplicarNegociacao(100, "venda", true), 110);
  assert.equal(aplicarNegociacao(100, "compra", false), 100);
  assert.deepEqual(comprar(100, 120), { ok: false, moedas: 100 });
  assert.deepEqual(comprar(100, 20), { ok: true, moedas: 80 });
  assert.equal(pesoMoedasKg(250), 2.5);
});

test("Desespero, instabilidade, morte e penalidades", () => {
  const atributos = Object.fromEntries(ATRIBUTOS.map((a) => [a, 10])) as Atributos;
  const m = escalarMonstro({ vidaMax: 100, manaMax: 20, atributos, atributosDesespero: ["FOR", "RES", "AGI", "MAN"] }, 100);
  assert.equal(m.vidaMax, 150);
  assert.equal(m.manaMax, 30);
  assert.equal(m.atributos.FOR, 20);
  assert.equal(m.atributos.MAN, 10); // só 3 atributos
  assert.equal(escalarMonstro({ vidaMax: 100, manaMax: 20, atributos, atributosDesespero: ["FOR"] }, 0).vidaMax, 100);
  assert.equal(poderDeEncontro(10, 50), 12.5);
  assert.equal(faixaInstabilidade(0).faixa, "estavel");
  assert.equal(faixaInstabilidade(30).faixa, "inquieto");
  assert.equal(faixaInstabilidade(74).faixa, "volatil");
  assert.equal(faixaInstabilidade(100).faixa, "colapso");
  assert.equal(tipoDeMorte({ tipo: "monstro" }), "renascimento");
  assert.equal(tipoDeMorte({ tipo: "monstro", nomeado: true }), "verdadeira");
  assert.equal(tipoDeMorte({ tipo: "npc", nomeado: true }), "verdadeira");
  assert.equal(tipoDeMorte({ tipo: "jogador" }), "verdadeira");
  assert.equal(tipoDeMorte({ tipo: "outro" }), "criterio_do_mestre");
  assert.deepEqual(penalidadesPorMortes(1), { desespero: true, traco: "leve", perdaRecursosMax: 0, perdaEquipamento: false, bloqueioHabilidade: false });
  assert.equal(penalidadesPorMortes(3).perdaRecursosMax, 0.25);
  assert.equal(penalidadesPorMortes(4).perdaEquipamento, true);
  assert.equal(penalidadesPorMortes(6).bloqueioHabilidade, true);
  assert.deepEqual(estadoAoRenascer(43, 22), { vida: 43, mana: 22, condicoes: [], recargas: {} });
});
