import { test } from "node:test";
import assert from "node:assert/strict";
import { compilarHabilidade, validarTermos, quaseDuplicata, variacoes } from "../src/index.js";

const perto = (a: number | undefined, b: number, eps = 0.01) => assert.ok(a !== undefined && Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("Agulha de Gelo (T1)", () => {
  const h = compilarHabilidade({ termos: ["frm_agulha", "cmp_gelo"], tier: 1 });
  assert.equal(h.valida, true, h.erros.join());
  perto(h.danoBase, 8 / 1.1);
  assert.equal(h.dano, 7);
  assert.equal(h.mana, 4);
  assert.equal(h.atributoAcerto, "INT");
});

test("Esfera de Fogo Incendiária (T2)", () => {
  const h = compilarHabilidade({ termos: ["frm_esfera", "cmp_fogo", "efe_incendiario"], tier: 2 });
  assert.equal(h.valida, true, h.erros.join());
  perto(h.danoBase, 14 / 2.2 / 1.5);
  assert.equal(h.dano, 4);
  assert.equal(h.danoContinuo, 2);
  assert.equal(h.mana, 6);
  assert.equal(h.recarga, 2);
});

test("Avanço de Lança Carregado e Paralisante (T3)", () => {
  const h = compilarHabilidade({ termos: ["frm_lanca", "est_carregado", "efe_paralisante", "are_avanco"], tier: 3 });
  assert.equal(h.valida, true, h.erros.join());
  perto(h.danoBase, 22 / (1.3 * 0.9 * 0.8 * 0.75) - 4);
  assert.equal(h.dano, 27);
  assert.equal(h.mana, 8);
  assert.equal(h.slot, "acao+movimento");
  assert.equal(h.preparoTurnos, 1);
  assert.equal(h.atributoAcerto, "MAN");
  assert.deepEqual(h.papeis?.sort(), ["controle", "dano", "mobilidade"]);
  assert.equal(h.papel, "hibrida");
});

test("exemplos do guerreiro draconiano (8.19)", () => {
  const punho = compilarHabilidade({ termos: ["frm_punho", "cmp_fogo", "efe_incendiario"], tier: 1 });
  assert.equal(punho.dano, 6);
  assert.equal(punho.danoContinuo, 3);
  assert.equal(punho.mana, 4);
  assert.deepEqual(punho.tiposDano?.map((t) => t.fracao), [0.5, 0.5]);

  const escudo = compilarHabilidade({ termos: ["frm_escudo", "cmp_draconico"], tier: 1 });
  assert.equal(escudo.slot, "reacao");
  assert.equal(escudo.dano, 5); // absorção
  assert.equal(escudo.mana, 3);

  const avanco = compilarHabilidade({ termos: ["frm_lanca", "cmp_draconico", "efe_provocacao", "are_avanco"], tier: 2 });
  assert.equal(avanco.dano, 13);
  assert.equal(avanco.mana, 6);

  const brasa = compilarHabilidade({ termos: ["frm_lanca", "cmp_fogo", "est_carregado", "efe_incendiario", "are_avanco"], tier: 3 });
  assert.equal(brasa.dano, 21);
  assert.equal(brasa.danoContinuo, 10);
  assert.equal(brasa.mana, 8);
});

test("escala por andar de criação (S = 1 + 0,75 × andar)", () => {
  const a0 = compilarHabilidade({ termos: ["frm_agulha", "cmp_gelo"], tier: 1, andarCriacao: 0 });
  const a2 = compilarHabilidade({ termos: ["frm_agulha", "cmp_gelo"], tier: 1, andarCriacao: 2 });
  perto(a2.dano! / a0.dano!, 2.5, 0.2);
  assert.equal(a2.mana, a0.mana);
});

test("validações: complexidade, tier, conflitos, pool, duplicidades", () => {
  assert.ok(validarTermos(["frm_agulha", "cmp_gelo", "efe_incendiario", "est_manter"], 1).some((e) => e.includes("Complexidade")));
  assert.ok(validarTermos(["frm_agulha", "efe_paralisante"], 1).some((e) => e.includes("tier")));
  assert.ok(validarTermos(["frm_lanca", "est_carregado", "est_frenetico"], 3).some((e) => e.includes("Conflito")));
  assert.ok(validarTermos(["frm_agulha", "cmp_fogo"], 1, new Set(["frm_agulha"])).some((e) => e.includes("pool")));
  assert.ok(validarTermos(["cmp_fogo"], 1).some((e) => e.includes("FORMA")));
  assert.ok(validarTermos(["frm_agulha", "xxx"], 1).some((e) => e.includes("desconhecido")));
  assert.equal(compilarHabilidade({ termos: ["cmp_fogo"], tier: 1 }).valida, false);
});

test("área: esfera e avanço atingem vários alvos; agulha não", () => {
  assert.equal(compilarHabilidade({ termos: ["frm_esfera"], tier: 1 }).area, true);
  assert.equal(compilarHabilidade({ termos: ["frm_lanca", "are_avanco"], tier: 1 }).area, true);
  assert.equal(compilarHabilidade({ termos: ["frm_agulha"], tier: 1 }).area, false);
});

test("reação tem teto de 60% e piso de custo", () => {
  const h = compilarHabilidade({ termos: ["frm_escudo"], tier: 2 });
  perto(h.poder, 14 * 0.6);
});

test("frenético: recarga −1 e mana +20%", () => {
  const base = compilarHabilidade({ termos: ["frm_agulha", "cmp_fogo"], tier: 2 });
  const fren = compilarHabilidade({ termos: ["frm_agulha", "cmp_fogo", "est_frenetico"], tier: 2 });
  assert.equal(fren.recarga, base.recarga! - 1);
  assert.ok(fren.danoBase! < base.danoBase!);
});

test("quase-duplicata e variações", () => {
  const a = "frm_lanca|cmp_fogo|efe_incendiario|are_avanco";
  assert.equal(quaseDuplicata(a, "frm_lanca|cmp_fogo|efe_incendiario|are_salto"), true);
  assert.equal(quaseDuplicata(a, "frm_espada|cmp_gelo|efe_paralisante|are_avanco"), false);
  const v = variacoes({ termos: ["frm_agulha", "cmp_fogo"], tier: 1 }, "COMPOSICAO", ["cmp_gelo", "cmp_raio", "cmp_fogo"]);
  assert.equal(v.length, 2);
});
