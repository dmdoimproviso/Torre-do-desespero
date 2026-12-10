import type { Tier } from "./tipos.js";
/** Teto de poder por tier no andar 0. */
export declare const TETO_TIER: Record<Tier, number>;
export declare const RECARGA_PADRAO: Record<Tier, number>;
export declare const FATOR_REACAO = 0.6;
export declare const TRAVA_DANO = 1.5;
export declare const TETO_CREDITO_LIMITACAO = 0.4;
/** Mínimos que dependem da força da habilidade (poder final). */
export declare const recargaMinima: (poder: number) => number;
/** 40% do custo base (0,5 × poder). */
export declare const manaMinima: (poder: number) => number;
