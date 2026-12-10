import { test } from "node:test";
import assert from "node:assert/strict";
import { criarRng } from "../_shared/regras/index.js";
import { rolar } from "../_shared/servicos/rolagem.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OBSERVADOR, OUTRO, cenario, darItem } from "./cenario.ts";
import { dados } from "./fake_db.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));
const base = { campanhaId: "camp1" };

test("fórmula livre: rola no servidor, registra no log da mesa e devolve o detalhe", async () => {
  const db = cenario();
  const r = await rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "2d6+3" }, criarRng(1));
  assert.equal(r.tipo, "formula");
  assert.equal(r.autor, "Aria");
  assert.ok((r as any).resultado.total >= 5 && (r as any).resultado.total <= 15);
  const ev = db.t("eventos").find((e) => e.tipo === "rolagem");
  assert.equal(ev.visibilidade, "publico");
  assert.equal(ev.autor_id, "u1");
  assert.equal(ev.dados.formula, "2d6+3");
});

test("fórmula com variáveis da ficha: atributo, modificador no andar, maestria, nível e andar", async () => {
  const db = cenario(); // Aria: INT 14, demais 10; nível 1 (maestria 2); andar 0
  const r: any = await rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "d20+@modINT+@maestria+@nivel+@andar+@FOR" }, dados(10));
  assert.equal(r.resultado.total, 10 + 2 + 2 + 1 + 0 + 10);
  assert.deepEqual(r.resultado.variaveis, { modINT: 2, maestria: 2, nivel: 1, andar: 0, FOR: 10 });
  db.achar("personagens", "pj1").andar_atual = 1;
  const r2: any = await rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "@modINT" }, dados(1));
  assert.equal(r2.resultado.total, -3); // ⌊(14 − 10 − 10) ÷ 2⌋
});

test("os atributos efetivos (modificadores e itens equipados) entram nas variáveis", async () => {
  const db = cenario();
  darItem(db, "anel", { tipo: "joia", bonus_atributos: { FOR: 2 } }, { local: "equipado", slot: "anel" });
  db.achar("personagens", "pj1").modificadores = [{ id: "m", nome: "Bênção", tipo: "buff", efeitos: [{ atributo: "FOR", valor: 4 }], ate_s: null }];
  const r: any = await rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "@FOR" }, dados(1));
  assert.equal(r.resultado.total, 16);
});

test("fórmulas com repetição, manter, pool e erro", async () => {
  const db = cenario();
  const atributos: any = await rolar(db, MESTRE, { ...base, tipo: "formula", formula: "11#5d4dl1", visibilidade: "mestre" }, criarRng(5));
  assert.equal(atributos.resultado.repeticoes.length, 11);
  assert.equal(atributos.oculta, true);
  const pool: any = await rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "5d6>=5" }, criarRng(6));
  assert.equal(pool.resultado.total, pool.resultado.repeticoes[0].grupos[0].sucessos);
  assert.equal(await status(rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "2d" }, criarRng(1))), 422);
  assert.equal(await status(rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "d20+@sorte" }, criarRng(1))), 422);
  assert.equal(await status(rolar(db, JOGADOR, { ...base, tipo: "formula", formula: " " }, criarRng(1))), 422);
});

test("teste de atributo: conta aberta, dificuldade vira CD e há chance de sucesso", async () => {
  const db = cenario(); // INT 14: mod +2; maestria +2
  const r: any = await rolar(db, JOGADOR, { ...base, tipo: "teste", atributo: "INT", dificuldade: "media" }, dados(12));
  assert.deepEqual(r.teste.componentes.map((c: any) => [c.nome, c.valor]), [["Mod Inteligência", 2], ["Maestria", 2]]);
  assert.equal(r.teste.total, 16);
  assert.equal(r.teste.cd, 15);
  assert.equal(r.teste.sucesso, true);
  assert.equal(r.dificuldade, "Média");
  assert.equal(r.rotulo, "Teste de Inteligência");
  const sem: any = await rolar(db, JOGADOR, { ...base, tipo: "teste", atributo: "FOR" }, dados(20));
  assert.equal(sem.teste.cd, undefined);
  assert.equal(sem.teste.natural20, true);
  assert.equal(await status(rolar(db, JOGADOR, { ...base, tipo: "teste" }, dados(5))), 422);
});

test("teste: a CD relativa usa o mod de referência da campanha e a especialização aplica pelas marcas", async () => {
  const db = cenario();
  db.achar("campanhas", "camp1").configuracao = { mod_referencia: 3 };
  db.achar("personagens", "pj1").especializacoes = [{ id: "esp_labia", nome: "Lábia", largura: "dominio", atributo: "CAR", grau: 2, tags: ["teste", "car"] }];
  const r: any = await rolar(db, JOGADOR, { ...base, tipo: "teste", atributo: "CAR", dificuldade: "dificil" }, dados(10));
  assert.equal(r.teste.cd, 23);
  assert.deepEqual(r.teste.componentes.map((c: any) => c.nome), ["Mod Carisma", "Maestria", "Especialização"]);
  assert.equal(r.teste.total, 10 + 0 + 2 + 2);
  const fora: any = await rolar(db, JOGADOR, { ...base, tipo: "teste", atributo: "FOR" }, dados(10));
  assert.equal(fora.teste.componentes.length, 2); // a especialização é de CAR
});

test("só o mestre define CD numérica, vantagem, bônus extra, contexto e destinatários", async () => {
  const db = cenario();
  for (const extra of [{ cd: 12 }, { modo: "vantagem" as const }, { bonusExtra: 2 }, { tagsExtra: ["montado"] }, { visibilidade: "selecionados" as const, visivelPara: ["u1"] }]) {
    assert.equal(await status(rolar(db, JOGADOR, { ...base, tipo: "teste", atributo: "FOR", ...extra }, dados(10))), 403, JSON.stringify(extra));
  }
  const m: any = await rolar(db, MESTRE, { ...base, tipo: "teste", atributo: "FOR", personagemId: "pj1", cd: 12, modo: "vantagem", bonusExtra: 3 }, dados(4, 15));
  assert.equal(m.teste.dado, 15);
  assert.equal(m.teste.total, 15 + 0 + 2 + 3);
  assert.equal(m.autor, "Mestre");
  assert.equal(m.personagemNome, "Aria");
  assert.equal(await status(rolar(db, MESTRE, { ...base, tipo: "formula", formula: "d20", visibilidade: "selecionados" }, dados(5))), 422); // sem destinatários
});

test("visibilidade: público, só mestre ou selecionados; o evento guarda quem pode ver", async () => {
  const db = cenario();
  await rolar(db, JOGADOR, { ...base, tipo: "formula", formula: "d100", visibilidade: "mestre" }, dados(5));
  await rolar(db, MESTRE, { ...base, tipo: "formula", formula: "d100", visibilidade: "selecionados", visivelPara: ["u1", "u2"] }, dados(5));
  const evs = db.t("eventos").filter((e) => e.tipo === "rolagem");
  assert.equal(evs[0].visibilidade, "mestre");
  assert.equal(evs[0].dados.oculta, true);
  assert.deepEqual(evs[1].visivel_para, ["u1", "u2"]);
});

test("modelos de rolagem da biblioteca: públicos para todos, privados só do mestre; o contexto vale para @esp", async () => {
  const db = cenario();
  db.semear("biblioteca", [
    { id: "r1", campanha_id: "camp1", tipo: "rolagem", chave: "rol_sorte", nome: "Teste de sorte", publico: true, dados: { formula: "d20+@modSOB+@esp", tags: ["sorte"] } },
    { id: "r2", campanha_id: "camp1", tipo: "rolagem", chave: "rol_segredo", nome: "Segredo", publico: false, dados: { formula: "d20" } },
  ]);
  db.achar("personagens", "pj1").especializacoes = [{ id: "esp_sorte", nome: "Sortudo", largura: "dominio", atributo: "SOB", grau: 2, tags: ["sorte"] }];
  const r: any = await rolar(db, JOGADOR, { ...base, tipo: "modelo", modelo: "rol_sorte" }, dados(10));
  assert.equal(r.rotulo, "Teste de sorte");
  assert.equal(r.resultado.total, 10 + 0 + 2); // mod SOB 0 + especialização +2 (as marcas batem)
  assert.equal(await status(rolar(db, JOGADOR, { ...base, tipo: "modelo", modelo: "rol_segredo" }, dados(10))), 403);
  assert.equal((await rolar(db, MESTRE, { ...base, tipo: "modelo", modelo: "rol_segredo" }, dados(10)) as any).resultado.total, 10);
  assert.equal(await status(rolar(db, MESTRE, { ...base, tipo: "modelo", modelo: "nao_existe" }, dados(10))), 404);
});

test("quem rola: observador não; jogador só com a própria ficha; sem ficha só fórmulas sem variáveis", async () => {
  const db = cenario();
  assert.equal(await status(rolar(db, OBSERVADOR, { ...base, tipo: "formula", formula: "d20" }, dados(5))), 403);
  assert.equal(await status(rolar(db, OUTRO, { ...base, tipo: "formula", formula: "d20", personagemId: "pj1" }, dados(5))), 403);
  const livre: any = await rolar(db, OUTRO, { ...base, tipo: "formula", formula: "d20+3" }, dados(5)); // u2 não tem ficha
  assert.equal(livre.autor, "Jogador");
  assert.equal(livre.resultado.total, 8);
  assert.equal(await status(rolar(db, OUTRO, { ...base, tipo: "formula", formula: "d20+@modFOR" }, dados(5))), 422);
  assert.equal(await status(rolar(db, OUTRO, { ...base, tipo: "teste", atributo: "FOR" }, dados(5))), 422);
  db.achar("personagens", "pj1").atributos_confirmados = false; // ficha ainda sem atributos
  assert.equal(await status(rolar(db, JOGADOR, { ...base, tipo: "teste", atributo: "FOR" }, dados(5))), 422);
});
