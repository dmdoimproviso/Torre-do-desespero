import { test } from "node:test";
import assert from "node:assert/strict";
import { descansar } from "../_shared/servicos/descanso.ts";
import { loja } from "../_shared/servicos/loja.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OUTRO, cenario, combateAtivo } from "./cenario.ts";
import { dados } from "./fake_db.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));

test("descanso: só o mestre; regenera vida e mana; avança o relógio; bloqueado em combate", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").vida_atual = 20;
  db.achar("personagens", "pj1").mana_atual = 0;
  assert.equal(await status(descansar(db, JOGADOR, { campanhaId: "camp1", horas: 8, qualidade: "sono" })), 403);
  assert.equal(await status(descansar(db, MESTRE, { campanhaId: "camp1", horas: 30, qualidade: "sono" })), 422);
  const r = await descansar(db, MESTRE, { campanhaId: "camp1", horas: 8, qualidade: "sono" });
  assert.equal(r.personagens[0]!.vida, 39); // 20 + 19,2
  assert.equal(r.personagens[0]!.mana, 26); // cheia
  assert.equal(db.achar("personagens", "pj1").vida_atual, 39);
  assert.ok(Math.abs(db.achar("personagens", "pj1").resto_vida - 0.2) < 1e-6);
  const rel = db.chamou("avancar_relogio");
  assert.equal(rel[0]!.args.p_segundos, 8 * 3600);
  assert.equal(rel[0]!.como, "usuario");

  await combateAtivo(db);
  assert.equal(await status(descansar(db, MESTRE, { campanhaId: "camp1", horas: 1, qualidade: "parado" })), 409);
});

test("descanso: sem suprimentos não regenera vida; sem avançar o relógio quando pedido", async () => {
  const db = cenario();
  db.achar("personagens", "pj1").vida_atual = 20;
  const r = await descansar(db, MESTRE, { campanhaId: "camp1", horas: 8, qualidade: "sono", semSuprimentos: ["pj1"], avancarRelogio: false });
  assert.equal(r.personagens[0]!.vida, 20);
  assert.equal(db.chamou("avancar_relogio").length, 0);
});

function comLoja() {
  const db = cenario();
  db.semear("biblioteca", [
    { id: "loja1", campanha_id: "camp1", tipo: "loja", chave: "loja_ferreiro", nome: "Ferreiro", publico: true, versao: 1,
      dados: { andar: 0, raridade_max: "incomum", estoque: [{ ref: "arm_espada", qtd: 2 }, { ref: "arm_rara", qtd: null }, { ref: "arm_lenda" }] } },
    { id: "loja2", campanha_id: "camp1", tipo: "loja", chave: "loja_oculta", nome: "Oculta", publico: false, versao: 1, dados: { estoque: [] } },
    { id: "it1", campanha_id: "camp1", tipo: "item", chave: "arm_espada", nome: "Espada média", publico: true, versao: 1, dados: { categoria_preco: "arma_media", raridade: "comum", rank: 0, tipo: "arma", peso_kg: 2 } },
    { id: "it2", campanha_id: "camp1", tipo: "item", chave: "arm_rara", nome: "Lâmina rara", publico: true, versao: 1, dados: { categoria_preco: "arma_media", raridade: "rara", rank: 0 } },
    { id: "it3", campanha_id: "camp1", tipo: "item", chave: "arm_lenda", nome: "Lâmina", publico: true, versao: 1, dados: { categoria_preco: "arma_pesada", raridade: "comum", rank: 0 } },
  ]);
  return db;
}
const comprar = (db: ReturnType<typeof comLoja>, extra: object = {}, ch = JOGADOR) =>
  loja(db, ch, { acao: "comprar", personagemId: "pj1", lojaId: "loja1", itemRef: "arm_espada", ...extra } as never, dados(15));

test("loja: comprar desconta moedas, entrega o item e baixa o estoque", async () => {
  const db = comLoja();
  const r = await comprar(db);
  assert.equal(r.acao, "comprar");
  assert.equal((r as any).preco, 20);
  assert.equal((r as any).saldo, 80);
  assert.equal(db.achar("personagens", "pj1").moedas, 80);
  assert.equal(db.t("itens").length, 1);
  assert.equal(db.achar("biblioteca", "loja1").dados.estoque[0].qtd, 1);
  await comprar(db);
  assert.equal(await status(comprar(db)), 409); // esgotado
});

test("loja: permissões, raridade, saldo e itens fora do estoque", async () => {
  const db = comLoja();
  assert.equal(await status(comprar(db, {}, OUTRO)), 403); // personagem de outro jogador
  assert.equal(await status(comprar(db, { lojaId: "loja2" })), 403); // loja não pública
  assert.equal(await status(comprar(db, { itemRef: "arm_rara" })), 403); // raridade acima do que a loja vende
  assert.equal(await status(comprar(db, { itemRef: "inexistente" })), 404);
  db.achar("personagens", "pj1").moedas = 10;
  assert.equal(await status(comprar(db)), 409); // saldo
  db.achar("personagens", "pj1").moedas = 100;
  const caro = await loja(db, JOGADOR, { acao: "comprar", personagemId: "pj1", lojaId: "loja1", itemRef: "arm_lenda" }, dados(15));
  assert.equal((caro as any).preco, 35);
});

test("loja: negociar rende 10% de desconto, uma vez por dia por mercador", async () => {
  const db = comLoja();
  // CAR 10 (+0) + maestria 2 contra CD 15: d20 = 15 passa
  const ok = await loja(db, JOGADOR, { acao: "comprar", personagemId: "pj1", lojaId: "loja1", itemRef: "arm_espada", negociar: true }, dados(15));
  assert.equal((ok as any).negociacao.sucesso, true);
  assert.equal((ok as any).preco, 18);
  assert.equal(await status(loja(db, JOGADOR, { acao: "comprar", personagemId: "pj1", lojaId: "loja1", itemRef: "arm_espada", negociar: true }, dados(15))), 409);
  db.achar("relogios", "camp1", "campanha_id").relogio_s += 86400; // outro dia
  const falha = await loja(db, JOGADOR, { acao: "comprar", personagemId: "pj1", lojaId: "loja1", itemRef: "arm_rara".replace("rara", "lenda"), negociar: true }, dados(2));
  assert.equal((falha as any).negociacao.sucesso, false);
  assert.equal((falha as any).preco, 35);
});

test("loja: vender paga 40%, não vende equipado nem item de outro", async () => {
  const db = comLoja();
  await comprar(db);
  const item = db.t("itens")[0];
  const v = await loja(db, JOGADOR, { acao: "vender", personagemId: "pj1", lojaId: "loja1", itemId: item.id }, dados(15));
  assert.equal((v as any).valor, 8);
  assert.equal(db.achar("personagens", "pj1").moedas, 88);
  assert.equal(db.t("itens").length, 0);

  await comprar(db);
  const it2 = db.t("itens")[0];
  it2.local = "equipado";
  assert.equal(await status(loja(db, JOGADOR, { acao: "vender", personagemId: "pj1", lojaId: "loja1", itemId: it2.id }, dados(15))), 409);
  db.semear("personagens", [{ id: "pj2", campanha_id: "camp1", dono_id: "u2", controle: "jogador", estado: "vivo", atributos: {}, nivel: 1, moedas: 0 }]);
  assert.equal(await status(loja(db, MESTRE, { acao: "vender", personagemId: "pj2", lojaId: "loja1", itemId: it2.id }, dados(15))), 404);
});
