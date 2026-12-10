import { test } from "node:test";
import assert from "node:assert/strict";
import { DIFICULDADES, cdDaDificuldade, criarRng, rolarFormula, rolarTesteDetalhado, validarFormula } from "../src/index.js";
import type { Rng } from "../src/index.js";

/** RNG roteirizado: cada par [valor, lados] produz exatamente aquele resultado no dado seguinte. */
const roteiro = (...pares: Array<[number, number]>): Rng => {
  let i = 0;
  return () => { const [v, lados] = pares[i++ % pares.length]!; return (v - 0.5) / lados; };
};
const ok = (r: ReturnType<typeof rolarFormula>) => { assert.equal(r.ok, true, r.ok ? "" : r.erro); return r as Extract<typeof r, { ok: true }>; };

test("contas simples, precedência e parênteses", () => {
  assert.equal(ok(rolarFormula(criarRng(1), "2+3*4")).total, 14);
  assert.equal(ok(rolarFormula(criarRng(1), "(2+3)*4")).total, 20);
  assert.equal(ok(rolarFormula(criarRng(1), "-3+10/4")).total, -0.5);
  assert.equal(ok(rolarFormula(criarRng(1), "  7 - 2 - 1 ")).total, 4);
  assert.equal(ok(rolarFormula(criarRng(1), "floor(7/2)+ceil(1.2)+round(2.5)+abs(-4)")).total, 3 + 2 + 3 + 4);
  assert.equal(ok(rolarFormula(criarRng(1), "max(3, 9, 4)-min(5,2)")).total, 7);
});

test("dados: soma, constante e o detalhe de cada dado", () => {
  const r = ok(rolarFormula(roteiro([4, 6], [5, 6]), "2d6+3"));
  assert.equal(r.total, 12);
  assert.deepEqual(r.repeticoes[0]!.grupos[0]!.dados.map((d) => d.valor), [4, 5]);
  assert.equal(r.repeticoes[0]!.grupos[0]!.notacao, "2d6");
  assert.equal(ok(rolarFormula(roteiro([17, 20]), "d20")).total, 17);
  assert.equal(ok(rolarFormula(roteiro([42, 100]), "d%")).total, 42);
  assert.equal(ok(rolarFormula(roteiro([3, 6], [6, 6], [6, 6]), "d6+2d6")).total, 15);
});

test("manter e descartar (kh, kl, dh, dl)", () => {
  const dados = [[3, 6], [6, 6], [1, 6], [5, 6]] as Array<[number, number]>;
  assert.equal(ok(rolarFormula(roteiro(...dados), "4d6kh3")).total, 14); // 3+6+5
  assert.equal(ok(rolarFormula(roteiro(...dados), "4d6dl1")).total, 14);
  assert.equal(ok(rolarFormula(roteiro(...dados), "4d6kl2")).total, 4); // 1+3
  assert.equal(ok(rolarFormula(roteiro(...dados), "4d6dh1")).total, 9); // 3+1+5
  const g = ok(rolarFormula(roteiro(...dados), "4d6kh3")).repeticoes[0]!.grupos[0]!;
  assert.deepEqual(g.dados.map((d) => d.descartado), [false, false, true, false]);
  assert.equal(ok(rolarFormula(roteiro([15, 20], [7, 20]), "2d20kh1")).total, 15); // vantagem
  assert.equal(ok(rolarFormula(roteiro([15, 20], [7, 20]), "2d20kl")).total, 7); // desvantagem
});

test("dados que explodem e rerrolagem", () => {
  const r = ok(rolarFormula(roteiro([6, 6], [6, 6], [2, 6]), "1d6!"));
  assert.equal(r.total, 14);
  assert.deepEqual(r.repeticoes[0]!.grupos[0]!.dados.map((d) => d.explodiu ?? false), [false, true, true]);
  const rr = ok(rolarFormula(roteiro([1, 6], [4, 6]), "1d6r1"));
  assert.equal(rr.total, 4);
  assert.equal(rr.repeticoes[0]!.grupos[0]!.dados[0]!.rerrolado, true);
  // explosão com limite: nunca trava
  const sempre = ok(rolarFormula(() => 0.9999, "1d6!"));
  assert.equal(sempre.repeticoes[0]!.grupos[0]!.dados.length, 11);
});

test("contagem de sucessos (pool de dados)", () => {
  const r = ok(rolarFormula(roteiro([5, 6], [2, 6], [6, 6], [4, 6], [5, 6]), "5d6>=5"));
  assert.equal(r.total, 3);
  assert.equal(r.repeticoes[0]!.grupos[0]!.sucessos, 3);
  assert.equal(ok(rolarFormula(roteiro([1, 10], [1, 10], [7, 10]), "3d10<=1")).total, 2);
  assert.equal(ok(rolarFormula(roteiro([3, 6], [3, 6], [4, 6]), "3d6=3")).total, 2);
  assert.equal(ok(rolarFormula(roteiro([3, 6], [3, 6], [4, 6]), "3d6>3+10")).total, 11); // a comparação vale só para o grupo
});

test("repetição: a notação 11#5d4dl1 dos atributos iniciais", () => {
  const r = ok(rolarFormula(criarRng(7), "11#5d4dl1"));
  assert.equal(r.lista, true);
  assert.equal(r.repeticoes.length, 11);
  assert.ok(r.repeticoes.every((x) => x.total >= 4 && x.total <= 16));
  assert.ok(r.repeticoes.every((x) => x.grupos[0]!.dados.filter((d) => d.descartado).length === 1));
  assert.equal(ok(rolarFormula(criarRng(7), "3#d20+2")).repeticoes.length, 3);
  assert.equal(ok(rolarFormula(criarRng(7), "d20")).lista, false);
});

test("variáveis da ficha", () => {
  const r = ok(rolarFormula(roteiro([12, 20]), "d20+@modFOR+@maestria", { modFOR: 3, maestria: 2 }));
  assert.equal(r.total, 17);
  assert.deepEqual(r.variaveis, { modFOR: 3, maestria: 2 });
  const falta = rolarFormula(criarRng(1), "d20+@sorte");
  assert.equal(falta.ok, false);
  assert.ok(!falta.ok && falta.erro.includes("@sorte"));
});

test("erros em português, com posição", () => {
  for (const [f, trecho] of [
    ["", "Escreva"], ["2d", "Não entendi"], ["2d6+", "terminou"], ["(2+3", "parêntese"], ["2d6)", "Não entendi"], ["d1", "lados"], ["0d6", "dados por grupo"],
    ["201d6", "dados por grupo"], ["4d6kh3dl1", "só um"], ["3d6dl3", "inválida"], ["50#d6+", "terminou"], ["51#d6", "Repita"], ["1/0", "zero"], ["floor()", "Não entendi"],
    ["max(1)", "recebe"], ["abc", "Não entendi"], ["@", "nome da variável"],
  ] as Array<[string, string]>) {
    const r = rolarFormula(criarRng(1), f);
    assert.equal(r.ok, false, f);
    assert.ok(!r.ok && r.erro.includes(trecho), `${f}: ${r.ok ? "" : r.erro}`);
  }
  const muitos = Array.from({ length: 21 }, () => "d6").join("+");
  assert.ok(!rolarFormula(criarRng(1), muitos).ok);
  assert.ok(!rolarFormula(criarRng(1), "1".repeat(201)).ok);
});

test("validar sem rolar", () => {
  const v = validarFormula("d20 + @modFOR + @esp");
  assert.deepEqual(v.ok && v.variaveis, ["modFOR", "esp"]);
  assert.equal(validarFormula("11#5d4dl1").ok && (validarFormula("11#5d4dl1") as { repeticoes: number }).repeticoes, 11);
  assert.equal(validarFormula("2d").ok, false);
});

test("estatística: 4d6kh3 tem média perto de 12,24 e 2d20kh1 perto de 13,8", () => {
  const rng = criarRng(99);
  let a = 0;
  let b = 0;
  const n = 4000;
  for (let i = 0; i < n; i++) {
    a += (rolarFormula(rng, "4d6kh3") as { total: number }).total;
    b += (rolarFormula(rng, "2d20kh1") as { total: number }).total;
  }
  assert.ok(Math.abs(a / n - 12.24) < 0.2, `${a / n}`);
  assert.ok(Math.abs(b / n - 13.82) < 0.4, `${b / n}`);
});

test("teste do sistema: componentes, CD, crítico e chance", () => {
  const comp = [{ nome: "Força", valor: 2 }, { nome: "Maestria", valor: 2 }, { nome: "Especialização", valor: 2 }];
  const r = rolarTesteDetalhado(roteiro([12, 20]), { componentes: comp, cd: 15 });
  assert.equal(r.bonus, 6);
  assert.equal(r.total, 18);
  assert.equal(r.sucesso, true);
  assert.equal(r.critico, false);
  assert.equal(r.chance, 0.6); // (21 + 6 − 15) ÷ 20
  assert.equal(r.faixa, "disputado");
  const crit = rolarTesteDetalhado(roteiro([20, 20]), { componentes: comp, cd: 15 });
  assert.equal(crit.critico, true);
  assert.equal(rolarTesteDetalhado(roteiro([20, 20]), { componentes: [{ nome: "x", valor: 0 }], cd: 25 }).critico, false); // 20 que não passa
  const vant = rolarTesteDetalhado(roteiro([4, 20], [17, 20]), { componentes: comp, modo: "vantagem", cd: 15 });
  assert.deepEqual(vant.dados, [4, 17]);
  assert.equal(vant.dado, 17);
  assert.equal(rolarTesteDetalhado(roteiro([4, 20], [17, 20]), { componentes: comp, modo: "desvantagem" }).dado, 4);
  const semCd = rolarTesteDetalhado(roteiro([20, 20]), { componentes: comp });
  assert.equal(semCd.sucesso, undefined);
  assert.equal(semCd.natural20, true);
  assert.equal(semCd.total, 26);
  assert.equal(rolarTesteDetalhado(roteiro([1, 20]), { componentes: [{ nome: "Mod", valor: 10 }], cd: 11 }).faixa, "garantido");
});

test("dificuldade relativa vira CD", () => {
  assert.equal(cdDaDificuldade("facil"), 10);
  assert.equal(cdDaDificuldade("media"), 15);
  assert.equal(cdDaDificuldade("dificil", 3), 23);
  assert.equal(cdDaDificuldade("heroica"), 25);
  assert.equal(DIFICULDADES.heroica.rotulo, "Heroica");
});
