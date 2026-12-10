import { test } from "node:test";
import assert from "node:assert/strict";
import { escolher, liberar, sugerir } from "../_shared/servicos/melhorias.ts";
import { estudar } from "../_shared/servicos/marcas.ts";
import { encerrarCombate } from "../_shared/servicos/combate.ts";
import { usarHabilidade } from "../_shared/servicos/acao.ts";
import { avaliarClasse, ofertarClasse, responderClasse } from "../_shared/servicos/classes.ts";
import { adicionarEspecializacao, removerEspecializacao } from "../_shared/servicos/especializacoes.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { JOGADOR, MESTRE, OUTRO, cenario, combateAtivo } from "./cenario.ts";
import { dados } from "./fake_db.ts";

const status = async (p: Promise<unknown>) => p.then(() => 200, (e) => (e instanceof ErroRegra ? e.status : 500));

// ---------------------------------------------------------------- melhorias de habilidade
function nivel3() {
  const db = cenario();
  db.achar("personagem_habilidades", "ph1").nivel = 3; // 2 melhorias disponíveis
  return db;
}

test("melhorias: o sistema recomenda, o mestre libera, o jogador escolhe", async () => {
  const db = nivel3();
  assert.equal(await status(sugerir(db, JOGADOR, "ph1")), 403);
  const s = await sugerir(db, MESTRE, "ph1");
  assert.equal(s.vagas, 2);
  const ids = s.opcoes.map((o) => o.id);
  assert.ok(ids.includes("dano_10") && ids.includes("mana_10") && ids.includes("recarga_1"));
  assert.ok(!ids.includes("efeito:efe_paralisante")); // tier 2

  assert.equal(await status(liberar(db, JOGADOR, "ph1", ["dano_10"])), 403);
  assert.equal(await status(liberar(db, MESTRE, "ph1", [])), 422);
  assert.equal(await status(liberar(db, MESTRE, "ph1", ["efeito:efe_paralisante"])), 422); // fora das recomendadas
  const lib = await liberar(db, MESTRE, "ph1", ["dano_10", "recarga_1"]);
  assert.deepEqual(lib.opcoes.map((o) => o.id), ["dano_10", "recarga_1"]);
  assert.equal(await status(liberar(db, MESTRE, "ph1", ["dano_10"])), 409); // já há oferta pendente

  assert.equal(await status(escolher(db, OUTRO, lib.ofertaId, "dano_10")), 403);
  assert.equal(await status(escolher(db, JOGADOR, lib.ofertaId, "mana_10")), 422); // não liberada
  const r = await escolher(db, JOGADOR, lib.ofertaId, "dano_10");
  assert.equal(r.escolhida, "Dano +10%");
  assert.equal(r.agora.dano, 8);
  assert.deepEqual(db.achar("personagem_habilidades", "ph1").upgrades, ["dano_10"]);
  assert.equal(await status(escolher(db, JOGADOR, lib.ofertaId, "dano_10")), 409); // oferta já usada
  assert.equal((await sugerir(db, MESTRE, "ph1")).vagas, 1);
});

test("melhorias: sem vaga no nível, não libera; mínimos de recarga e mana valem", async () => {
  const db = cenario(); // nível 1: nenhuma melhoria
  assert.equal(await status(liberar(db, MESTRE, "ph1", ["dano_10"])), 409);
  const db2 = nivel3();
  db2.achar("personagem_habilidades", "ph1").tier = 2;
  db2.achar("biblioteca", "bib_hab1").dados.tier = 2; // T2: recarga 2, mínimo 1
  db2.achar("personagem_habilidades", "ph1").upgrades = ["recarga_1"];
  db2.achar("personagem_habilidades", "ph1").nivel = 4;
  const ids = (await sugerir(db2, MESTRE, "ph1")).opcoes.map((o) => o.id);
  assert.ok(!ids.includes("recarga_1")); // já no mínimo da força
  assert.ok(ids.includes("mana_10"));
});

test("melhorias: pool da ficha limita efeitos e áreas recomendados", async () => {
  const db = nivel3();
  db.achar("personagens", "pj1").fontes = { classe: "cls_x" };
  db.semear("biblioteca", [{ id: "cls_x_id", campanha_id: "camp1", tipo: "classe", chave: "cls_x", nome: "X", publico: true, versao: 1, dados: { termos: ["efe_provocacao"] } }]);
  const ids = (await sugerir(db, MESTRE, "ph1")).opcoes.map((o) => o.id);
  assert.ok(ids.includes("efeito:efe_provocacao"));
  assert.ok(!ids.includes("efeito:efe_aterrorizante"));
  assert.ok(!ids.some((i) => i.startsWith("area:")));
});

test("a melhoria escolhida vale em combate (dano +10%)", async () => {
  const db = cenario();
  db.achar("personagem_habilidades", "ph1").upgrades = ["dano_10", "efeito:efe_provocacao"];
  db.achar("personagem_habilidades", "ph1").nivel = 3;
  const { pj, mon } = await combateAtivo(db);
  const r = await usarHabilidade(db, JOGADOR, { combateId: "cmb1", participanteId: pj, habilidadeId: "ph1", alvoIds: [mon] }, dados(15, 3));
  assert.equal(r.alvos[0]!.dano, 8); // 7,27 × 1,1 = 8,0
  const er = db.achar("combate_segredos", mon, "participante_id").estado_real;
  assert.ok(er.condicoes.some((c: any) => c.id === "provocacao")); // efeito acrescentado pela melhoria
});

// ---------------------------------------------------------------- marcas de uso e estudo
test("marcas de uso: contadas na cena (máx. 3), aplicadas ao encerrar; subir de nível gera rascunho para o mestre", async () => {
  const db = cenario();
  const { pj, mon } = await combateAtivo(db);
  db.achar("personagem_habilidades", "ph1").marcas = 9;
  await usarHabilidade(db, JOGADOR, { combateId: "cmb1", participanteId: pj, habilidadeId: "ph1", alvoIds: [mon] }, dados(15));
  const r = await encerrarCombate(db, MESTRE, "cmb1");
  const ph = db.achar("personagem_habilidades", "ph1");
  assert.equal(ph.nivel, 2);
  assert.equal(ph.marcas, 0); // 9 + 1 = 10 = marcas para sair do nível 1
  assert.equal(r.habilidadesQueSubiram.length, 1);
  const rascunho = db.t("ofertas").find((o) => o.tipo === "upgrade");
  assert.equal(rascunho.estado, "rascunho");
  assert.ok(rascunho.conteudo.sugeridas.includes("dano_10"));
  assert.deepEqual(rascunho.conteudo.opcoes, []); // o jogador só vê o que o mestre liberar
});

test("estudo: mestre, 1 vez por dia, 3 + ⌊mod INT ÷ 2⌋ marcas, no máximo 50% do nível", async () => {
  const db = cenario();
  assert.equal(await status(estudar(db, JOGADOR, { habilidadeId: "ph1" })), 403);
  const a = await estudar(db, MESTRE, { habilidadeId: "ph1" });
  assert.equal(a.marcasOferecidas, 4); // 3 + ⌊2 ÷ 2⌋
  assert.equal(a.marcas, 4);
  assert.equal(db.chamou("avancar_relogio")[0]!.args.p_segundos, 3600);
  assert.equal(await status(estudar(db, MESTRE, { habilidadeId: "ph1" })), 409); // já estudou hoje
  db.achar("relogios", "camp1", "campanha_id").relogio_s += 86400;
  const b = await estudar(db, MESTRE, { habilidadeId: "ph1" });
  assert.equal(b.marcas, 5); // o teto de estudo no nível 1 é 5
  assert.equal(b.nivel, 1);
  db.achar("relogios", "camp1", "campanha_id").relogio_s += 86400;
  const c = await estudar(db, MESTRE, { habilidadeId: "ph1" });
  assert.equal(c.marcas, 5);
  assert.equal(c.nivel, 1); // só estudar nunca sobe a habilidade
  await combateAtivo(db);
  assert.equal(await status(estudar(db, MESTRE, { habilidadeId: "ph1" })), 409); // há combate ativo
});

// ---------------------------------------------------------------- classes
function comClasses() {
  const db = cenario();
  db.semear("biblioteca", [
    { id: "cls1", campanha_id: "camp1", tipo: "classe", chave: "cls_guerreiro", nome: "Guerreiro", publico: true, versao: 1, dados: { descricao: "Combate corpo a corpo", requisitos: [] } },
    { id: "cls2", campanha_id: "camp1", tipo: "classe", chave: "cls_cavaleiro_sombrio", nome: "Cavaleiro Sombrio", publico: false, versao: 1,
      dados: { descricao: "Guerreiro em pacto com as trevas", requisitos: [{ tipo: "flag", chave: "pacto_sombrio" }, { tipo: "mortes", min: 2 }], termos: ["cmp_trevas"] } },
  ]);
  db.achar("personagens", "pj1").fontes = { classe: "cls_guerreiro", nucleos: ["nuc_trevas"] };
  return db;
}

test("classes: o mestre cria a proposta, o jogador aceita; habilidades já aprendidas ficam", async () => {
  const db = comClasses();
  assert.equal(await status(avaliarClasse(db, JOGADOR, "pj1", "cls_cavaleiro_sombrio")), 403);
  const av = await avaliarClasse(db, MESTRE, "pj1", "cls_cavaleiro_sombrio");
  assert.equal(av.ok, false);
  assert.equal(av.faltando.length, 2);

  assert.equal(await status(ofertarClasse(db, JOGADOR, { personagemId: "pj1", classe: "cls_cavaleiro_sombrio", motivo: "x" })), 403);
  assert.equal(await status(ofertarClasse(db, MESTRE, { personagemId: "pj1", classe: "cls_cavaleiro_sombrio", motivo: " " })), 422);
  assert.equal(await status(ofertarClasse(db, MESTRE, { personagemId: "pj1", classe: "cls_guerreiro", motivo: "x" })), 409); // já tem
  assert.equal(await status(ofertarClasse(db, MESTRE, { personagemId: "pj1", classe: "cls_inexistente", motivo: "x" })), 404);
  const o = await ofertarClasse(db, MESTRE, { personagemId: "pj1", classe: "cls_cavaleiro_sombrio", motivo: "Fez um pacto na masmorra" });
  assert.equal(o.requisitosPendentes.length, 2); // só avisa: o mestre decide
  assert.equal(await status(ofertarClasse(db, MESTRE, { personagemId: "pj1", classe: "cls_cavaleiro_sombrio", motivo: "outra" })), 409); // duplicada

  assert.equal(await status(responderClasse(db, OUTRO, o.ofertaId, true)), 403);
  const r = await responderClasse(db, JOGADOR, o.ofertaId, true);
  assert.equal(r.aceita, true);
  const f = db.achar("personagens", "pj1").fontes;
  assert.equal(f.classe, "cls_cavaleiro_sombrio");
  assert.deepEqual(f.classes_anteriores, ["cls_guerreiro"]);
  assert.deepEqual(f.nucleos, ["nuc_trevas"]);
  assert.equal(db.t("personagem_habilidades").length, 3);
  assert.equal(await status(responderClasse(db, JOGADOR, o.ofertaId, true)), 409);
});

test("classes: o jogador pode recusar e a ficha não muda", async () => {
  const db = comClasses();
  const o = await ofertarClasse(db, MESTRE, { personagemId: "pj1", classe: "cls_cavaleiro_sombrio", motivo: "Convite do pacto" });
  const r = await responderClasse(db, JOGADOR, o.ofertaId, false);
  assert.equal(r.aceita, false);
  assert.equal(db.achar("personagens", "pj1").fontes.classe, "cls_guerreiro");
  assert.equal(db.achar("ofertas", o.ofertaId).estado, "recusada");
  assert.equal(db.t("eventos").some((e) => e.tipo === "classe_recusada" && e.visibilidade === "mestre"), true);
});

test("classes: requisitos cumpridos aparecem como ok", async () => {
  const db = comClasses();
  const p = db.achar("personagens", "pj1");
  p.flags = ["pacto_sombrio"];
  p.mortes = 2;
  const av = await avaliarClasse(db, MESTRE, "pj1", "cls_cavaleiro_sombrio");
  assert.equal(av.ok, true);
});

// ---------------------------------------------------------------- especializações
test("especializações: o mestre adiciona por atributo; regras conferidas; pontos recalculados", async () => {
  const db = cenario();
  const dominio = { id: "esp_dist", nome: "Armas à distância", largura: "dominio" as const, atributo: "MAN" as const, grau: 2, tags: ["arma", "distancia"] };
  assert.equal(await status(adicionarEspecializacao(db, JOGADOR, "pj1", dominio)), 403);
  const a = await adicionarEspecializacao(db, MESTRE, "pj1", dominio);
  assert.equal(a.pontosLivres, 5); // 6 − 1
  const foco = { id: "foc_arco", nome: "Arco curto", largura: "foco" as const, atributo: "MAN" as const, grau: 2, tags: ["arco_curto"] };
  assert.equal(await status(adicionarEspecializacao(db, MESTRE, "pj1", foco)), 422); // falta o pai
  const esp = { id: "esp_arco", nome: "Arco", largura: "especializacao" as const, atributo: "MAN" as const, grau: 2, pai: "esp_dist", tags: ["arco"] };
  const b = await adicionarEspecializacao(db, MESTRE, "pj1", esp);
  assert.equal(b.pontosLivres, 3); // 5 − 2
  assert.deepEqual(Object.keys(b.especializacoes), ["MAN"]);
  assert.equal(b.especializacoes.MAN!.length, 2);
  assert.equal(db.achar("personagens", "pj1").pontos_especializacao, 3);
  assert.equal(db.t("eventos").some((e) => e.tipo === "especializacao_adicionada" && e.visivel_para.includes("u1")), true);

  const forte = { id: "esp_for", nome: "Esforço", largura: "dominio" as const, atributo: "FOR" as const, grau: 4, tags: [] };
  assert.equal(await status(adicionarEspecializacao(db, MESTRE, "pj1", forte)), 422); // grau acima do teto do nível
  const f = await adicionarEspecializacao(db, MESTRE, "pj1", forte, true); // o mestre passa por cima
  assert.ok(f.avisos.length > 0);
  assert.deepEqual(Object.keys(f.especializacoes).sort(), ["FOR", "MAN"]);
});

test("especializações: remover respeita dependências", async () => {
  const db = cenario();
  await adicionarEspecializacao(db, MESTRE, "pj1", { id: "d", nome: "D", largura: "dominio", atributo: "MAN", grau: 2, tags: [] });
  await adicionarEspecializacao(db, MESTRE, "pj1", { id: "e", nome: "E", largura: "especializacao", atributo: "MAN", grau: 2, pai: "d", tags: [] });
  assert.equal(await status(removerEspecializacao(db, MESTRE, "pj1", "d")), 409);
  assert.equal(await status(removerEspecializacao(db, JOGADOR, "pj1", "e")), 403);
  const r = await removerEspecializacao(db, MESTRE, "pj1", "e");
  assert.equal(r.pontosLivres, 5);
  assert.equal(await status(removerEspecializacao(db, MESTRE, "pj1", "nada")), 404);
});
