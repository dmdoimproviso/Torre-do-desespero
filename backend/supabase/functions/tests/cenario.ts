import { FakeDb, atributos } from "./fake_db.ts";

export const MESTRE = { usuarioId: "m1", papel: "mestre" as const };
export const JOGADOR = { usuarioId: "u1", papel: "jogador" as const };
export const OUTRO = { usuarioId: "u2", papel: "jogador" as const };
export const OBSERVADOR = { usuarioId: "ob1", papel: "observador" as const };

/** Campanha com mestre, dois jogadores, 1 PJ (Aria, INT 14), uma criatura e um combate em preparação. */
export function cenario(): FakeDb {
  const db = new FakeDb();
  db.semear("campanhas", [{ id: "camp1", andar_atual: 0, configuracao: {} }]);
  db.semear("membros", [
    { campanha_id: "camp1", usuario_id: "m1", papel: "mestre" },
    { campanha_id: "camp1", usuario_id: "u1", papel: "jogador" },
    { campanha_id: "camp1", usuario_id: "u2", papel: "jogador" },
    { campanha_id: "camp1", usuario_id: "ob1", papel: "observador" },
  ]);
  db.semear("relogios", [{ campanha_id: "camp1", relogio_s: 0, s_por_turno: 6, modo: "combate_rapido", visibilidade: "visivel", visivel_para: [], amanhecer_h: 6 }]);
  db.semear("personagens", [{
    id: "pj1", campanha_id: "camp1", dono_id: "u1", tipo: "pj", controle: "jogador", estado: "vivo", nomeado: false, nome: "Aria",
    altura_m: 1.7, peso_kg: 70, atributos: atributos({ INT: 14 }), nivel: 1, vida_atual: 40, mana_atual: 21, resto_vida: 0, resto_mana: 0,
    moedas: 100, desespero: 0, mortes: 0, fontes: {}, condicoes: [], flags: [], especializacoes: [],
    atributos_confirmados: true, modificadores: [], andar_atual: 0, pontos_atributo_pendentes: 0, tracos: [],
  }]);
  db.semear("biblioteca", [
    { id: "bib_hab1", campanha_id: "camp1", tipo: "habilidade", chave: "hab_agulha_gelo", nome: "Agulha de Gelo", publico: false, versao: 1, dados: { termos: ["frm_agulha", "cmp_gelo"], tier: 1, andar_criacao: 0 } },
    {
      id: "bib_mon1", campanha_id: "camp1", tipo: "criatura", chave: "mon_goblin", nome: "Goblin", publico: false, versao: 1,
      dados: { atributos: atributos(), habilidades: [
        { id: "mh1", nome: "Soco", termos: ["frm_punho"], tier: 1, andar_criacao: 0 },
        { id: "mh2", nome: "Soco em Brasa", termos: ["frm_punho", "cmp_fogo", "efe_incendiario"], tier: 1, andar_criacao: 0 },
      ] },
    },
    {
      id: "bib_mon2", campanha_id: "camp1", tipo: "criatura", chave: "mon_capitao", nome: "Capitão Voss", publico: false, versao: 1,
      dados: { atributos: atributos(), nomeado: true, habilidades: [{ id: "mh1", nome: "Soco", termos: ["frm_punho"], tier: 1, andar_criacao: 0 }] },
    },
    { id: "bib_hab2", campanha_id: "camp1", tipo: "habilidade", chave: "hab_esfera", nome: "Esfera de Fogo", publico: false, versao: 1, dados: { termos: ["frm_esfera", "cmp_fogo"], tier: 2, andar_criacao: 0 } },
    { id: "bib_hab3", campanha_id: "camp1", tipo: "habilidade", chave: "hab_barreira", nome: "Barreira", publico: false, versao: 1, dados: { termos: ["frm_barreira"], tier: 1, andar_criacao: 0 } },
  ]);
  db.semear("personagem_habilidades", [
    { id: "ph1", personagem_id: "pj1", upgrades: [], marcas: 0, marcas_estudo_nivel: 0, biblioteca_id: "bib_hab1", versao: 1, termos: null, nivel: 1, bloqueada: false },
    { id: "ph2", personagem_id: "pj1", upgrades: [], marcas: 0, marcas_estudo_nivel: 0, biblioteca_id: "bib_hab2", versao: 1, termos: null, nivel: 1, bloqueada: false },
    { id: "ph3", personagem_id: "pj1", upgrades: [], marcas: 0, marcas_estudo_nivel: 0, biblioteca_id: "bib_hab3", versao: 1, termos: null, nivel: 1, bloqueada: false },
  ]);
  db.semear("combates", [{ id: "cmb1", campanha_id: "camp1", andar: 0, rodada: 1, estado: "preparando", turno_atual: 0, rev: 0 }]);
  return db;
}

/** Monta o combate Aria × criatura, já ativo, com Aria em primeiro. Devolve os ids dos participantes. */
export async function combateAtivo(db: FakeDb, criaturaId = "bib_mon1") {
  const { adicionarParticipantes } = await import("../_shared/servicos/combate.ts");
  const r = await adicionarParticipantes(db, MESTRE, "cmb1", [{ personagemId: "pj1" }, { criaturaId }]);
  const [pj, mon] = r.participantes.map((p) => p.id);
  db.achar("combate_participantes", pj!).ordem = 0;
  db.achar("combate_participantes", mon!).ordem = 1;
  Object.assign(db.achar("combates", "cmb1"), { estado: "ativo", turno_atual: 0 });
  return { pj: pj!, mon: mon! };
}

/** Equipa Aria com uma arma (item equipado na ficha) antes de montar o combate. */
export function equiparArma(db: FakeDb, dados: Record<string, unknown>) {
  db.semear("itens", [{ id: "arma1", campanha_id: "camp1", personagem_id: "pj1", nome: "Arma", local: "equipado", slot: "arma_principal", quantidade: 1, peso_kg: 1, dados: { tipo: "arma", rank: 0, qualidade: "comum", nivel: 1, melhorias: [], tipo_dano: "cortante", ...dados } }]);
}

/** Item no inventário de Aria (por padrão na mochila). */
export function darItem(db: FakeDb, id: string, dados: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  db.semear("itens", [{ id, campanha_id: "camp1", personagem_id: "pj1", nome: id, local: "carregado", slot: null, quantidade: 1, peso_kg: 1, visivel_jogadores: false, dados, ...extra }]);
}
