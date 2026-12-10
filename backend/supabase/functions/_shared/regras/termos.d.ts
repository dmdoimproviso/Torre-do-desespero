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
export declare const TERMOS: ReadonlyMap<string, Termo>;
/** Pares de termos que não podem coexistir. */
export declare const CONFLITOS: ReadonlyArray<readonly [string, string]>;
