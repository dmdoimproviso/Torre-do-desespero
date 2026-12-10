import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compilarHabilidade, sugerirUpgrades, recargaMinima, manaMinima, danoDesarmado, mediaDesarmado, atributoDeAtaque, tagsDeAtaque,
  tagsDeHabilidade, especializacoesAplicaveis, bonusEspecializacao, avaliarRequisitos, rotuloUpgrade, criarRng, ATRIBUTOS,
  type Atributos, type Especializacao,
} from "../src/index.js";

const perto = (a: number | undefined, b: number, eps = 0.01) => assert.ok(a !== undefined && Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const agulha = (upgrades: string[] = [], tier: 1 | 2 | 3 | 4 = 1) => compilarHabilidade({ termos: ["frm_agulha", "cmp_gelo"], tier, upgrades });

test("mínimos de mana e recarga acompanham a força da habilidade", () => {
  assert.equal(recargaMinima(8), 0);
  assert.equal(recargaMinima(14), 1);
  assert.equal(recargaMinima(22), 2);
  assert.equal(recargaMinima(35), 3);
  assert.equal(manaMinima(14), 3);
  assert.equal(manaMinima(8), 2);
  // sem melhorias, uma recarga abaixo do mínimo da força é recusada
  const baixa = compilarHabilidade({ termos: ["frm_agulha", "cmp_gelo"], tier: 3, recarga: 0 });
  assert.equal(baixa.valida, false);
  assert.ok(baixa.erros.some((e) => e.includes("Recarga abaixo do mínimo")));
});

test("dano +10%: dano sobe, poder sobe, mana sobe 8%", () => {
  const base = agulha();
  const m = agulha(["dano_10"]);
  assert.equal(m.valida, true, m.erros.join());
  perto(m.danoBase, base.danoBase! * 1.1);
  perto(m.poder, 8.8);
  assert.equal(m.mana, 4); // 3,6 × 1,08 = 3,89
  assert.equal(base.mana, 4);
  const muitas = agulha(Array(10).fill("dano_10"));
  assert.equal(muitas.valida, false);
  assert.ok(muitas.erros.some((e) => e.includes("teto do tier seguinte")));
});

test("eficiência: recarga −1 e mana −10% com retorno decrescente e piso", () => {
  const base = agulha([], 2); // T2: recarga 2, mana 6
  assert.equal(base.recarga, 2);
  assert.equal(base.mana, 6);
  assert.equal(agulha(["recarga_1"], 2).recarga, 1);
  assert.equal(agulha(["recarga_1", "recarga_1"], 2).recarga, 1); // piso: ⌊14/10⌋ = 1
  assert.equal(agulha(["mana_10"], 2).mana, 5); // −10%, no mínimo −1
  assert.equal(agulha(["mana_10", "mana_10"], 2).mana, 4);
  const tres = agulha(["mana_10", "mana_10", "mana_10"], 2);
  assert.equal(tres.mana, 3); // a 3ª rende 50%, e o piso é ⌈0,2 × 14⌉ = 3
  assert.ok(tres.mana! >= manaMinima(tres.poder!));
  // piso de mana: 40% do custo base
  const muitas = agulha(Array(8).fill("mana_10"), 2);
  assert.ok(muitas.mana! >= manaMinima(14));
  assert.equal(muitas.dano, base.dano); // eficiência não muda o dano
});

test("efeito e área como melhoria", () => {
  const ef = agulha(["efeito:efe_aterrorizante"]);
  assert.equal(ef.valida, true, ef.erros.join());
  assert.deepEqual(ef.efeitosExtras, ["efe_aterrorizante"]);
  assert.equal(ef.mana, 5); // 3,6 × 1,2
  assert.equal(ef.recarga, 2); // efeito forte: +1 turno
  assert.equal(ef.testes?.some((t) => t.efeito === "efe_aterrorizante" && t.teste === "VON"), true);
  assert.equal(agulha(["efeito:efe_paralisante"]).valida, false); // exige tier 2

  const ar = agulha(["area:are_frente"]);
  assert.equal(ar.valida, true, ar.erros.join());
  assert.equal(ar.area, true);
  assert.equal(ar.recarga, 2);
  assert.equal(agulha(["area:are_avanco"]).valida, false); // movimento não entra como melhoria
  assert.equal(agulha(["area:are_frente", "area:are_posicao"]).valida, false); // só uma área
  assert.equal(compilarHabilidade({ termos: ["frm_esfera"], tier: 1, upgrades: ["area:are_frente"] }).valida, false); // a forma já cobre
  assert.equal(agulha(["efeito:efe_aterrorizante", "efeito:efe_provocacao", "efeito:efe_corromper"]).valida, false); // no máximo 2
});

test("alcance e duração só quando fazem sentido", () => {
  perto(agulha(["alcance_50"]).alcanceM, 27);
  assert.equal(compilarHabilidade({ termos: ["frm_escudo"], tier: 1, upgrades: ["alcance_50"] }).valida, false);
  assert.equal(agulha(["duracao_1"]).valida, false); // sem efeito com duração
  const inc = compilarHabilidade({ termos: ["frm_agulha", "cmp_fogo", "efe_incendiario"], tier: 1, upgrades: ["duracao_1"] });
  assert.equal(inc.valida, true, inc.erros.join());
  assert.equal(inc.duracaoExtra, 1);
  assert.equal(agulha(["inexistente"]).valida, false);
});

test("sugestões: só o que cabe nas regras, com prévia", () => {
  const ops = sugerirUpgrades({ termos: ["frm_agulha", "cmp_gelo"], tier: 1 });
  const ids = ops.map((o) => o.id);
  assert.ok(ids.includes("dano_10") && ids.includes("mana_10") && ids.includes("efeito:efe_aterrorizante") && ids.includes("area:are_frente"));
  assert.ok(!ids.includes("efeito:efe_paralisante")); // tier 2
  assert.ok(!ids.includes("duracao_1")); // sem efeito com duração
  assert.ok(ids.includes("recarga_1")); // T1: recarga 1, mínimo 0
  const dano = ops.find((o) => o.id === "dano_10")!;
  assert.equal(dano.tipo, "potencia");
  assert.equal(dano.previa.dano, 8);
  // pool limita as opções
  const so = sugerirUpgrades({ termos: ["frm_agulha", "cmp_gelo"], tier: 1 }, new Set(["efe_provocacao"])).map((o) => o.id);
  assert.ok(so.includes("efeito:efe_provocacao") && !so.includes("efeito:efe_aterrorizante"));
  // eficiência que não melhora nada não é sugerida
  const t2 = sugerirUpgrades({ termos: ["frm_agulha", "cmp_gelo"], tier: 2, upgrades: ["recarga_1"] }).map((o) => o.id);
  assert.ok(!t2.includes("recarga_1")); // já no mínimo da força
  assert.ok(t2.includes("mana_10"));
  assert.equal(rotuloUpgrade("efeito:efe_paralisante"), "Efeito: Paralisante");
});

test("ataque básico: mão limpa usa FOR; arma usa MAN; foco mágico usa INT", () => {
  assert.equal(atributoDeAtaque(null), "FOR");
  assert.equal(atributoDeAtaque("desarmado"), "FOR");
  assert.equal(atributoDeAtaque("espada" as never), "MAN");
  assert.equal(atributoDeAtaque("media"), "MAN");
  assert.equal(atributoDeAtaque("foco_magico"), "INT");
  perto(mediaDesarmado(11), 2.75);
  perto(mediaDesarmado(31), 7.75);
  const rng = criarRng(3);
  for (let i = 0; i < 200; i++) {
    const d = danoDesarmado(rng, 21);
    assert.ok(d >= 2 && d <= 8, `${d}`);
  }
  assert.equal(danoDesarmado(() => 0, 5), 1); // mínimo 1
  assert.deepEqual(tagsDeAtaque("arco_curto", "perfurante").sort(), ["arco", "arco_curto", "arma", "ataque_basico", "distancia", "perfurante"].sort());
  assert.ok(tagsDeAtaque(null).includes("desarmado"));
});

test("especializações aplicáveis ao teste: tags no contexto e o mais específico vence", () => {
  const lista: Especializacao[] = [
    { id: "d", largura: "dominio", atributo: "MAN", grau: 2, tags: ["arma", "distancia"] },
    { id: "e", largura: "especializacao", atributo: "MAN", grau: 4, pai: "d", tags: ["arco"] },
    { id: "f", largura: "foco", atributo: "MAN", grau: 6, pai: "e", tags: ["arco_curto", "montado"] },
    { id: "g", largura: "dominio", atributo: "FOR", grau: 2, tags: ["desarmado"] },
  ];
  const ctx = tagsDeAtaque("arco_curto", "perfurante");
  assert.deepEqual(especializacoesAplicaveis(lista, "MAN", ctx).map((e) => e.id), ["d", "e"]);
  assert.equal(bonusEspecializacao(especializacoesAplicaveis(lista, "MAN", ctx), 10), 4);
  assert.equal(bonusEspecializacao(especializacoesAplicaveis(lista, "MAN", [...ctx, "montado"]), 10), 6); // o mestre declara o contexto
  assert.deepEqual(especializacoesAplicaveis(lista, "FOR", tagsDeAtaque(null)).map((e) => e.id), ["g"]);
  assert.ok(tagsDeHabilidade(["frm_lanca", "cmp_fogo", "efe_incendiario"]).includes("marcial"));
  assert.ok(tagsDeHabilidade(["frm_agulha", "cmp_gelo"]).includes("magia"));
});

test("requisitos de classe (informativos)", () => {
  const atributos = Object.fromEntries(ATRIBUTOS.map((a) => [a, 12])) as Atributos;
  const ficha = { flags: ["pacto_sombrio"], atributos, mortes: 3, nivel: 4, fontes: { classe: "cls_guerreiro", nucleos: ["nuc_trevas"] }, especializacoes: [{ id: "esp_espada", grau: 4 }] };
  const ok = avaliarRequisitos(ficha, [
    { tipo: "flag", chave: "pacto_sombrio" }, { tipo: "atributo", atributo: "FOR", min: 12 }, { tipo: "mortes", min: 3 },
    { tipo: "classe", chave: "cls_guerreiro" }, { tipo: "nucleo", chave: "nuc_trevas" }, { tipo: "especializacao", id: "esp_espada", grauMin: 4 },
  ]);
  assert.equal(ok.ok, true);
  const falha = avaliarRequisitos(ficha, [{ tipo: "flag", chave: "outro" }, { tipo: "atributo", atributo: "INT", min: 20 }, { tipo: "nivel", min: 10 }, { tipo: "raca", chave: "rac_elfo" }]);
  assert.equal(falha.ok, false);
  assert.equal(falha.faltando.length, 4);
  assert.ok(falha.faltando[1]!.motivo.includes("INT precisa de 20"));
});
