import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveDe, criaturaVazia, descreverRequisito, formDeCriatura, montarClasse, montarCriatura, montarModificador, previaDaCriatura, requisitoDe } from "../src/biblioteca.ts";

test("chave a partir do nome", () => {
  assert.equal(chaveDe("mon", "Goblin Xamã"), "mon_goblin_xama");
  assert.equal(chaveDe("cls", "Cavaleiro Sombrio"), "cls_cavaleiro_sombrio");
});

test("criatura: o formulário vira dados válidos e os erros aparecem", () => {
  const f = { ...criaturaVazia(), nome: "Goblin", cobertura: "Fogo, Água, Terra", nucleos: "Terra", RF: "4" };
  const r = montarCriatura(f);
  assert.deepEqual(r.erros, []);
  assert.equal(r.dados!.atributos.FOR, 10);
  assert.deepEqual(r.dados!.defesas, { RF: 4, RP: 0, RM: 0, cobertura: ["fogo", "agua"] }); // no máximo 2 elementos
  assert.deepEqual(r.dados!.nucleos, ["terra"]);
  assert.equal(r.dados!.limite_mod_agi, undefined);
  assert.ok(montarCriatura({ ...f, nome: " " }).erros.length > 0);
  assert.ok(montarCriatura({ ...f, atributos: { ...f.atributos, FOR: "0" } }).erros.some((e) => e.startsWith("FOR")));
  assert.ok(montarCriatura({ ...f, peso: "0" }).erros.length > 0);
  assert.ok(montarCriatura({ ...f, RP: "-1" }).erros.length > 0);
  assert.ok(montarCriatura({ ...f, desespero: "120" }).erros.length > 0);
  assert.ok(montarCriatura({ ...f, atributosDesespero: ["FOR", "RES", "AGI", "MAN"] }).erros.length > 0);
  assert.equal(montarCriatura({ ...f, limiteAgi: "2" }).dados!.limite_mod_agi, 2);
  assert.ok(montarCriatura({ ...f, limiteAgi: "x" }).erros.length > 0);
});

test("abrir uma criatura salva devolve o mesmo formulário", () => {
  const original = { ...criaturaVazia(), nome: "Capitão Voss", nomeado: true, desespero: "60", atributosDesespero: ["FOR" as const], limiteAgi: "0", RP: "8", tipoDano: "cortante" as const };
  const { dados } = montarCriatura(original);
  const volta = formDeCriatura("Capitão Voss", dados!);
  assert.equal(volta.nomeado, true);
  assert.equal(volta.limiteAgi, "0");
  assert.equal(volta.RP, "8");
  assert.deepEqual(montarCriatura(volta).dados, dados);
});

test("prévia: vida, mana, esquiva, Desespero e redução das defesas no andar", () => {
  const { dados } = montarCriatura({ ...criaturaVazia(), nome: "Goblin", RF: "10", RP: "12" });
  const p = previaDaCriatura(dados!, 0);
  assert.equal(p.vidaMax, 40);
  assert.equal(p.manaMax, 20);
  assert.equal(p.esquiva, 10);
  assert.deepEqual(p.reducoes, { fisica: 50, perfuracao: 55, magica: 0 });
  const forte = montarCriatura({ ...criaturaVazia(), nome: "Rei", desespero: "50", atributosDesespero: ["AGI"] }).dados!;
  const pf = previaDaCriatura(forte, 0);
  assert.equal(pf.vidaMax, 50); // ×1,25
  assert.equal(pf.modAGI, 2); // AGI 10 + 5 do Desespero
  assert.equal(pf.multiplicadorDePoder, 1.25);
  // no andar 1 as mesmas defesas reduzem menos (K = 20)
  assert.equal(previaDaCriatura(dados!, 1).reducoes.fisica, 33);
});

test("requisitos de classe: construção e descrição", () => {
  assert.deepEqual(requisitoDe("flag", "Pacto Sombrio", "").requisito, { tipo: "flag", chave: "pacto_sombrio" });
  assert.deepEqual(requisitoDe("mortes", "3", "").requisito, { tipo: "mortes", min: 3 });
  assert.deepEqual(requisitoDe("atributo", "INT", "14").requisito, { tipo: "atributo", atributo: "INT", min: 14 });
  assert.deepEqual(requisitoDe("especializacao", "Arco", "4").requisito, { tipo: "especializacao", id: "esp_arco", grauMin: 4 });
  assert.ok(requisitoDe("mortes", "0", "").erro);
  assert.ok(requisitoDe("atributo", "XX", "14").erro);
  assert.ok(requisitoDe("flag", " ", "").erro);
  assert.ok(requisitoDe("especializacao", "Arco", "3").erro);
  assert.equal(descreverRequisito({ tipo: "atributo", atributo: "INT", min: 14 }), "INT 14 ou mais");
  assert.equal(descreverRequisito({ tipo: "especializacao", id: "esp_arco", grauMin: 4 }), "Especialização esp_arco em +4 ou mais");
});

test("classe: nome e descrição obrigatórios", () => {
  const base = { nome: "Guerreiro", descricao: " Combate corpo a corpo ", termos: ["frm_espada"], requisitos: [], publico: true };
  assert.deepEqual(montarClasse(base).dados, { descricao: "Combate corpo a corpo", termos: ["frm_espada"], requisitos: [] });
  assert.ok(montarClasse({ ...base, nome: "" }).erros.length > 0);
  assert.ok(montarClasse({ ...base, descricao: " " }).erros.length > 0);
});

test("regra de modificador: valores inteiros e não nulos", () => {
  const ok = montarModificador({ nome: "Sangue frio", tipo: "buff", efeitos: [{ atributo: "VON", valor: "2" }, { atributo: "FOR", valor: "" }] });
  assert.deepEqual(ok.dados, { tipo: "buff", efeitos: [{ atributo: "VON", valor: 2 }] });
  assert.ok(montarModificador({ nome: "", tipo: "buff", efeitos: [{ atributo: "VON", valor: "2" }] }).erros.length > 0);
  assert.ok(montarModificador({ nome: "X", tipo: "buff", efeitos: [{ atributo: "VON", valor: "" }] }).erros.length > 0);
  assert.ok(montarModificador({ nome: "X", tipo: "debuff", efeitos: [{ atributo: "VON", valor: "0" }] }).erros.length > 0);
  assert.ok(montarModificador({ nome: "X", tipo: "debuff", efeitos: [{ atributo: "VON", valor: "1,5" }] }).erros.length > 0);
  assert.deepEqual(montarModificador({ nome: "X", tipo: "debuff", efeitos: [{ atributo: "RES", valor: "−3" }] }).dados!.efeitos, [{ atributo: "RES", valor: -3 }]);
});
