import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reducao, danoFinal, danoDividido, defesasArmadura, calcularArma, rolarDanoArma, criarRng,
  multiplicadorElemental, bonusCobertura, situacaoAlcance, mediaDado, subirDado, pmGanhos, marcasParaNivelArma,
  type Arma,
} from "../src/index.js";

test("redução de armadura R/(R+K) com teto de 75%", () => {
  assert.ok(Math.abs(reducao(4, 0) - 4 / 14) < 1e-9);
  assert.ok(Math.abs(reducao(12, 0) - 12 / 22) < 1e-9);
  assert.equal(reducao(1000, 0), 0.75);
  assert.equal(reducao(0, 2), 0);
  // R=60: 60% no andar 3, teto no andar 0
  assert.ok(Math.abs(reducao(60, 3) - 60 / 100) < 1e-9);
  assert.equal(reducao(60, 0), 0.75);
});

test("armadura com rank igual ao andar mantém a redução", () => {
  const a0 = defesasArmadura("pesada", 0);
  const a3 = defesasArmadura("pesada", 3);
  assert.ok(Math.abs(reducao(a0.RP, 0) - reducao(a3.RP, 3)) < 1e-9);
});

test("dano final: arredonda para baixo, mínimo 1, crítico antes da armadura", () => {
  const leve = defesasArmadura("leve", 0);
  assert.equal(danoFinal({ bruto: 10, tipo: "cortante", defesas: leve, andar: 0 }), 7); // 10 × (1 − 4/14) = 7,14
  assert.equal(danoFinal({ bruto: 10, tipo: "cortante", defesas: leve, andar: 0, critico: true }), 10); // 15 × 0,714
  assert.equal(danoFinal({ bruto: 1, tipo: "impacto", defesas: defesasArmadura("pesada", 0), andar: 0 }), 1);
  assert.equal(danoFinal({ bruto: 10, tipo: "verdadeiro", defesas: leve, andar: 0 }), 10);
  const pesada = defesasArmadura("pesada", 0);
  const comPen = danoFinal({ bruto: 20, tipo: "perfurante", defesas: pesada, andar: 0, penetracao: 0.2 });
  const semPen = danoFinal({ bruto: 20, tipo: "perfurante", defesas: pesada, andar: 0 });
  assert.ok(comPen > semPen);
});

test("RM: genérica vale 50%, elemento coberto vale 100%", () => {
  const manto = defesasArmadura("magica", 0, { cobertura: ["fogo"] });
  assert.ok(Math.abs(reducao(10, 0) - 0.5) < 1e-9);
  const fogo = danoFinal({ bruto: 20, tipo: "magico:fogo", defesas: manto, andar: 0 });
  const agua = danoFinal({ bruto: 20, tipo: "magico:agua", defesas: manto, andar: 0 });
  assert.equal(fogo, 10);
  assert.equal(agua, 13); // 20 × (1 − 5/15)
});

test("dano dividido (golpe marcial com composição)", () => {
  const leve = defesasArmadura("leve", 0);
  const total = danoDividido([{ bruto: 3, tipo: "impacto" }, { bruto: 3, tipo: "magico:fogo" }], leve, 0);
  assert.equal(total, 2 + 2);
});

test("elementos, cobertura e alcance", () => {
  assert.equal(multiplicadorElemental("fogo", "agua"), 1.25);
  assert.equal(multiplicadorElemental("fogo", "fogo"), 1);
  assert.equal(bonusCobertura("parcial"), 2);
  assert.equal(bonusCobertura("tres_quartos"), 5);
  assert.equal(bonusCobertura("total"), null);
  assert.equal(situacaoAlcance(24, 24), "normal");
  assert.equal(situacaoAlcance(40, 24), "desvantagem");
  assert.equal(situacaoAlcance(49, 24), "impossivel");
});

const espada = (extra: Partial<Arma> = {}): Arma => ({ categoria: "media", rank: 0, qualidade: "comum", nivel: 1, melhorias: [], ...extra });

test("dano da arma: dado + ⌊0,75 × média × rank⌋", () => {
  assert.equal(calcularArma(espada()).danoMedio, 4.5);
  assert.equal(calcularArma(espada({ rank: 2 })).plano, 6);
  assert.equal(mediaDado("2d6"), 7);
  assert.equal(subirDado("1d12", 1), "2d6");
  assert.equal(subirDado("2d6", 3), "2d6");
});

test("melhorias de arma: PM, limites e propriedades", () => {
  const ok = calcularArma(espada({ qualidade: "fina", nivel: 2, melhorias: [{ tipo: "afiar" }, { tipo: "precisao" }] }));
  assert.deepEqual(ok.erros, []);
  assert.equal(ok.dado, "1d10");
  assert.equal(ok.precisao, 1);
  const estourou = calcularArma(espada({ melhorias: [{ tipo: "afiar" }] }));
  assert.ok(estourou.erros.some((e) => e.includes("PM insuficientes")));
  const tres = calcularArma(espada({ qualidade: "lendaria", nivel: 5, melhorias: [{ tipo: "afiar" }, { tipo: "afiar" }, { tipo: "afiar" }] }));
  assert.ok(tres.erros.some((e) => e.includes("Afiar")));
  assert.equal(pmGanhos(espada({ qualidade: "rara", rank: 1, nivel: 3 })), 2 + 4 + 2);
  assert.equal(marcasParaNivelArma(3), 15);
  const penetrante = calcularArma(espada({ qualidade: "rara", nivel: 1, melhorias: [{ tipo: "propriedade", propriedade: "penetrante" }] }));
  assert.ok(Math.abs(penetrante.penetracao - 0.2) < 1e-9);
});

test("rolar dano de arma é limitado pelo dado + plano", () => {
  const rng = criarRng(7);
  for (let i = 0; i < 200; i++) {
    const d = rolarDanoArma(rng, espada({ rank: 1 }));
    assert.ok(d >= 1 + 3 && d <= 8 + 3);
  }
});
