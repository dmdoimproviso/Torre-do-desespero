import type { Tier } from "./tipos.js";

export type Categoria = "FORMA" | "COMPOSICAO" | "EFEITO" | "ESTADO" | "AREA";

export interface Forma {
  id: string;
  categoria: "FORMA";
  rotulo: string;
  slot: "acao" | "reacao";
  alcanceM: number;
  /** Alvo é o próprio conjurador: sem penalidade de alcance. */
  self?: boolean;
  /** Fator de área próprio da forma (esfera = círculo). */
  fArea: number;
  marcial: boolean;
  resultado: "dano" | "absorcao" | "zona";
  /** Tipo físico quando não há composição. */
  tipoFisico?: "impacto" | "perfurante" | "arma";
  penetracao?: number;
  exigeArma?: string;
  /** Muralha: vida = fator × valor. */
  vidaPorPoder?: number;
}

export interface Composicao {
  id: string;
  categoria: "COMPOSICAO";
  rotulo: string;
  tipoDano: `magico:${string}`;
  familia: "basico" | "derivado" | "origem" | "puro";
  pais?: string[];
}

export interface Efeito {
  id: string;
  categoria: "EFEITO";
  rotulo: string;
  /** Fração do dano (dano contínuo). */
  P?: number;
  /** Custo fixo de poder. */
  C?: number;
  teste: "RES" | "VON" | null;
  tierMin: Tier;
  papel: "dano" | "controle" | "debuff" | "suporte";
  condicao?: string;
  duracao?: number;
}

export interface Estado {
  id: string;
  categoria: "ESTADO";
  rotulo: string;
  /** Crédito de limitação (reduz o poder). */
  L?: number;
  /** Fator multiplicativo de poder. */
  F?: number;
  recargaDelta?: number;
  manaMult?: number;
  preparoTurnos?: number;
  manutencao?: number;
}

export interface Area {
  id: string;
  categoria: "AREA";
  rotulo: string;
  fArea: number;
  /** Gasta ação e movimento (F_slot 0,8). */
  consomeMovimento?: boolean;
}

export type Termo = Forma | Composicao | Efeito | Estado | Area;

const f = (id: string, rotulo: string, p: Omit<Forma, "id" | "categoria" | "rotulo">): Forma => ({ id, categoria: "FORMA", rotulo, ...p });
const c = (id: string, rotulo: string, familia: Composicao["familia"], pais?: string[]): Composicao => ({
  id, categoria: "COMPOSICAO", rotulo, tipoDano: `magico:${id.replace("cmp_", "")}`, familia, pais,
});
const e = (id: string, rotulo: string, p: Omit<Efeito, "id" | "categoria" | "rotulo">): Efeito => ({ id, categoria: "EFEITO", rotulo, ...p });
const s = (id: string, rotulo: string, p: Omit<Estado, "id" | "categoria" | "rotulo">): Estado => ({ id, categoria: "ESTADO", rotulo, ...p });
const a = (id: string, rotulo: string, fArea: number, consomeMovimento = false): Area => ({ id, categoria: "AREA", rotulo, fArea, consomeMovimento });

const lista: Termo[] = [
  // FORMA
  f("frm_agulha", "Agulha", { slot: "acao", alcanceM: 18, fArea: 1, marcial: false, resultado: "dano", tipoFisico: "perfurante", penetracao: 0.2 }),
  f("frm_chute", "Chute", { slot: "acao", alcanceM: 1.5, fArea: 1, marcial: true, resultado: "dano", tipoFisico: "impacto" }),
  f("frm_punho", "Punho", { slot: "acao", alcanceM: 1.5, fArea: 1, marcial: true, resultado: "dano", tipoFisico: "impacto" }),
  f("frm_espada", "Espada", { slot: "acao", alcanceM: 1.5, fArea: 1, marcial: true, resultado: "dano", tipoFisico: "arma", exigeArma: "cortante" }),
  f("frm_lanca", "Lança", { slot: "acao", alcanceM: 3, fArea: 1, marcial: true, resultado: "dano", tipoFisico: "arma", exigeArma: "haste_ou_perfurante" }),
  f("frm_esgrima", "Esgrima", { slot: "acao", alcanceM: 1.5, fArea: 1, marcial: true, resultado: "dano", tipoFisico: "arma", exigeArma: "leve_ou_media" }),
  f("frm_esfera", "Esfera", { slot: "acao", alcanceM: 18, fArea: 2, marcial: false, resultado: "dano" }),
  f("frm_barreira", "Barreira", { slot: "acao", alcanceM: 9, fArea: 1, marcial: false, resultado: "absorcao" }),
  f("frm_escudo", "Escudo", { slot: "reacao", alcanceM: 0, self: true, fArea: 1, marcial: false, resultado: "absorcao" }),
  f("frm_parede", "Parede", { slot: "acao", alcanceM: 12, fArea: 1, marcial: false, resultado: "zona" }),
  f("frm_muralha", "Muralha", { slot: "acao", alcanceM: 12, fArea: 1, marcial: false, resultado: "zona", vidaPorPoder: 3 }),
  // COMPOSIÇÃO
  c("cmp_fogo", "Fogo", "basico"), c("cmp_agua", "Água", "basico"), c("cmp_terra", "Terra", "basico"),
  c("cmp_ar", "Ar", "basico"), c("cmp_raio", "Raio", "basico"), c("cmp_trevas", "Trevas", "basico"), c("cmp_luz", "Luz", "basico"),
  c("cmp_gelo", "Gelo", "derivado", ["agua", "ar"]), c("cmp_sombras", "Sombras", "derivado", ["trevas"]),
  c("cmp_madeira", "Madeira", "derivado", ["terra"]), c("cmp_magma", "Magma", "derivado", ["fogo", "terra"]),
  c("cmp_draconico", "Dracônico", "origem"), c("cmp_celestial", "Celestial", "origem"),
  c("cmp_eterico", "Etérico", "origem"), c("cmp_sangue", "Sangue", "origem"), c("cmp_mana", "Mana", "puro"),
  // EFEITO
  e("efe_incendiario", "Incendiário", { P: 0.5, teste: "RES", tierMin: 1, papel: "dano", condicao: "queimado", duracao: 2 }),
  e("efe_corrosivo", "Corrosivo", { C: 2, teste: "RES", tierMin: 2, papel: "debuff", duracao: 2 }),
  e("efe_eletrizante", "Eletrizante", { C: 1.5, teste: "RES", tierMin: 1, papel: "controle" }),
  e("efe_paralisante", "Paralisante", { C: 4, teste: "RES", tierMin: 2, papel: "controle", condicao: "paralisado", duracao: 1 }),
  e("efe_sonolento", "Sonolento", { C: 3, teste: "VON", tierMin: 2, papel: "controle" }),
  e("efe_aterrorizante", "Aterrorizante", { C: 3, teste: "VON", tierMin: 1, papel: "controle", condicao: "amedrontado", duracao: 2 }),
  e("efe_provocacao", "Provocação", { C: 2, teste: "VON", tierMin: 1, papel: "controle" }),
  e("efe_comando", "Comando", { C: 4, teste: "VON", tierMin: 3, papel: "controle" }),
  e("efe_corromper", "Corromper", { C: 2, teste: "RES", tierMin: 1, papel: "debuff", condicao: "enfraquecido", duracao: 2 }),
  e("efe_purificador", "Purificador", { C: 2, teste: null, tierMin: 1, papel: "suporte" }),
  e("efe_protetor", "Protetor", { C: 3, teste: null, tierMin: 1, papel: "suporte" }),
  // ESTADO
  s("est_meditativo", "Meditativo", { L: 0.15 }),
  s("est_carregado", "Carregado", { L: 0.25, preparoTurnos: 1 }),
  s("est_manter", "Manter", { F: 1.2, manutencao: 0.2 }),
  s("est_marcado", "Marcado", { L: 0.2 }),
  s("est_feroz", "Feroz", { L: 0.1 }),
  s("est_frenetico", "Frenético", { F: 1.15, recargaDelta: -1, manaMult: 1.2 }),
  s("est_astral", "Astral", { F: 1.15 }),
  // ÁREA
  a("are_posicao", "Posição", 2), a("are_tracar", "Traçar", 1.5), a("are_aereo", "Aéreo", 1.15),
  a("are_horizontal", "Horizontal", 1.5), a("are_vertical", "Vertical", 1.3), a("are_frente", "Frente", 1.5),
  a("are_avanco", "Avanço", 1.3, true), a("are_salto", "Salto", 1.5, true),
];

export const TERMOS: ReadonlyMap<string, Termo> = new Map(lista.map((t) => [t.id, t]));

/** Pares de termos que não podem coexistir. */
export const CONFLITOS: ReadonlyArray<readonly [string, string]> = [
  ["est_carregado", "est_frenetico"],
  ["est_meditativo", "are_avanco"],
  ["est_meditativo", "are_salto"],
];
