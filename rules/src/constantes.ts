import type { Tier } from "./tipos.js";

/** Teto de poder por tier no andar 0. */
export const TETO_TIER: Record<Tier, number> = { 1: 8, 2: 14, 3: 22, 4: 35 };
export const RECARGA_PADRAO: Record<Tier, number> = { 1: 1, 2: 2, 3: 3, 4: 3 };
export const FATOR_REACAO = 0.6;
export const TRAVA_DANO = 1.5;
export const TETO_CREDITO_LIMITACAO = 0.4;

/** Mínimos que dependem da força da habilidade (poder final). */
export const recargaMinima = (poder: number): number => Math.floor(poder / 10);
/** 40% do custo base (0,5 × poder). */
export const manaMinima = (poder: number): number => Math.ceil(0.2 * poder);
