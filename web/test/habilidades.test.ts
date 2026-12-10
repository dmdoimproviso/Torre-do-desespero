import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agruparEspecializacoes, alternarTermo, compilarDoConstrutor, montarEspecializacao, nomeSugerido, ofertaDeHabilidade, previaEmTexto,
  progressoDaHabilidade, resumoCompilado, slug, termosPorCategoria, textoDaEspecializacao, vagasDeMelhoria,
} from "../src/habilidades.ts";

test("progresso: marcas contra o que o nível pede (10 × n) e nível máximo", () => {
  assert.deepEqual(progressoDaHabilidade({ nivel: 1, marcas: 4 }), { nivel: 1, marcas: 4, necessario: 10, maximo: false, pct: 40 });
  assert.equal(progressoDaHabilidade({ nivel: 3, marcas: 30 }).pct, 100);
  assert.equal(progressoDaHabilidade({ nivel: 3, marcas: 15 }).necessario, 30);
  const max = progressoDaHabilidade({ nivel: 5, marcas: 0 });
  assert.equal(max.maximo, true);
  assert.equal(max.pct, 100);
});

test("melhorias disponíveis: um por nível acima do 1", () => {
  assert.equal(vagasDeMelhoria({ nivel: 1, upgrades: [] }), 0);
  assert.equal(vagasDeMelhoria({ nivel: 3, upgrades: ["dano_10"] }), 1);
  assert.equal(vagasDeMelhoria({ nivel: 5, upgrades: ["a", "b", "c", "d"] }), 0);
});

test("prévia de melhoria em texto", () => {
  assert.equal(previaEmTexto({ dano: 8, danoContinuo: 0, mana: 4, recarga: 1 }), "Dano 8, mana 4, recarga 1");
  assert.equal(previaEmTexto({ dano: 4, danoContinuo: 2, mana: 6, recarga: 2, alcanceM: 27 }), "Dano 4 (mais 2 contínuo), mana 6, recarga 2, alcance 27 m");
});

test("termos por categoria e alternância respeitando os limites", () => {
  const t = termosPorCategoria();
  assert.ok(t.FORMA.length >= 10 && t.COMPOSICAO.length >= 10 && t.EFEITO.length === 11 && t.ESTADO.length === 7 && t.AREA.length === 8);
  let s: string[] = [];
  s = alternarTermo(s, "frm_agulha");
  s = alternarTermo(s, "frm_lanca");
  assert.deepEqual(s, ["frm_lanca"]); // uma forma só
  s = alternarTermo(alternarTermo(alternarTermo(s, "cmp_fogo"), "cmp_gelo"), "cmp_raio");
  assert.deepEqual(s, ["frm_lanca", "cmp_gelo", "cmp_raio"]); // no máximo 2 composições
  s = alternarTermo(s, "cmp_gelo");
  assert.deepEqual(s, ["frm_lanca", "cmp_raio"]); // tocar de novo desliga
  s = alternarTermo(alternarTermo(s, "are_frente"), "are_posicao");
  assert.deepEqual(s.filter((x) => x.startsWith("are_")), ["are_posicao"]);
  assert.deepEqual(alternarTermo(s, "inexistente"), s);
});

test("nome sugerido a partir dos termos", () => {
  assert.equal(nomeSugerido(["frm_esfera", "cmp_fogo", "efe_incendiario"]), "Esfera de Fogo (incendiário)");
  assert.equal(nomeSugerido(["frm_lanca", "cmp_fogo", "est_carregado", "efe_incendiario", "are_avanco"]), "Lança de Fogo (incendiário, carregado, avanço)");
  assert.equal(nomeSugerido(["frm_agulha"]), "Agulha");
  assert.equal(nomeSugerido(["cmp_fogo"]), "");
});

test("o construtor compila com o motor de regras e resume o resultado", () => {
  const c = compilarDoConstrutor({ termos: ["frm_esfera", "cmp_fogo", "efe_incendiario"], tier: 2, andarCriacao: 0, intensidade: 1 });
  assert.equal(c.valida, true);
  assert.deepEqual(resumoCompilado(c), ["Ação", "Dano 4, mais 2 contínuo", "Mana 6", "Recarga 2", "Acerto com INT, atinge vários alvos", "Incendiário: resistido com RES"]);
  const ruim = compilarDoConstrutor({ termos: ["cmp_fogo"], tier: 1, andarCriacao: 0, intensidade: 1 });
  assert.equal(ruim.valida, false);
  const escudo = compilarDoConstrutor({ termos: ["frm_escudo", "cmp_draconico"], tier: 1, andarCriacao: 0, intensidade: 1 });
  assert.deepEqual(resumoCompilado(escudo).slice(0, 2), ["Reação", "Absorção 5"]);
  const mais = compilarDoConstrutor({ termos: ["frm_agulha", "cmp_gelo"], tier: 1, andarCriacao: 2, intensidade: 1 });
  assert.equal(mais.dano, 18); // 7,27 × 2,5 de escala no andar 2
});

test("oferta de habilidade: o que vai para a tabela de ofertas", () => {
  const o = ofertaDeHabilidade("c1", "p1", { nome: " Agulha de Gelo ", termos: ["frm_agulha", "cmp_gelo"], tier: 1, andarCriacao: 0, intensidade: 1 }, " Treino com o mestre ");
  assert.equal(o.tipo, "habilidade");
  assert.equal(o.estado, "pendente");
  assert.equal(o.gatilho_narrativo, "Treino com o mestre");
  assert.deepEqual(o.conteudo, { nome: "Agulha de Gelo", termos: ["frm_agulha", "cmp_gelo"], tier: 1, andar_criacao: 0, intensidade: 1, recarga: null });
});

test("especializações: agrupadas por atributo, texto e montagem com validação", () => {
  const lista = [
    { id: "a", nome: "Arco", largura: "especializacao" as const, atributo: "MAN" as const, grau: 4 },
    { id: "b", nome: "Venenos", largura: "dominio" as const, atributo: "RES" as const, grau: 2 },
    { id: "c", nome: "Armas à distância", largura: "dominio" as const, atributo: "MAN" as const, grau: 2 },
  ];
  const g = agruparEspecializacoes(lista);
  assert.deepEqual(g.map((x) => x.atributo), ["RES", "MAN"]); // na ordem da ficha
  assert.equal(g[1]!.itens.length, 2);
  assert.equal(textoDaEspecializacao(lista[0]!), "Arco, Especialização +4");
  assert.equal(slug("Armas à Distância!"), "armas_a_distancia");

  const ok = montarEspecializacao({ nome: "Arco curto", largura: "foco", atributo: "MAN", grau: "6", pai: "esp_arco", tags: "Arco Curto, montado" });
  assert.deepEqual(ok.erros, []);
  assert.deepEqual(ok.especializacao, { id: "esp_arco_curto", nome: "Arco curto", largura: "foco", atributo: "MAN", grau: 6, pai: "esp_arco", tags: ["arco_curto", "montado"] });
  assert.ok(montarEspecializacao({ nome: "X", largura: "foco", atributo: "MAN", grau: "6", pai: "", tags: "" }).erros.some((e) => e.includes("pai")));
  assert.ok(montarEspecializacao({ nome: "X", largura: "dominio", atributo: "MAN", grau: "4", pai: "", tags: "" }).erros.some((e) => e.includes("até +2")));
  assert.ok(montarEspecializacao({ nome: "X", largura: "dominio", atributo: "MAN", grau: "3", pai: "", tags: "" }).erros.length > 0);
  assert.ok(montarEspecializacao({ nome: " ", largura: "dominio", atributo: "MAN", grau: "2", pai: "", tags: "" }).erros.length > 0);
  assert.equal(montarEspecializacao({ nome: "Esforço", largura: "dominio", atributo: "FOR", grau: "2", pai: "ignorado", tags: "" }).especializacao!.pai, undefined);
});
