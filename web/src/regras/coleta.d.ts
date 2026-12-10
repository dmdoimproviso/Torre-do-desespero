import type { Raridade, Rng } from "./tipos.js";
export interface EntradaColeta {
    /** mod SOB + maestria + especialização aplicável. */
    bonus: number;
    raridade: Raridade;
    /** Mod de referência do andar (config da campanha). */
    modReferencia?: number;
    /** Tem especialização no ofício (herbalismo, mineração, lenhador, caça) em +2 ou mais. */
    experiente: boolean;
}
export interface ResultadoColeta {
    sucesso: boolean;
    critico: boolean;
    quantidade: number;
    /** Sem experiência no ofício, o material sai bruto (−1 ponto de propriedade na criação). */
    qualidade: "maestria" | "bruta";
    cd: number;
    dado: number;
    total: number;
}
/**
 * Matéria-prima (plantas, minérios, madeira, partes de animal): teste contra a dificuldade da raridade.
 * Sucesso rende 1; margem de 5 ou mais, +1; crítico (20 que passa), +1. Sem experiência no ofício,
 * a quantidade cai pela metade (mínimo 1) e o material sai bruto. Espólio simples não passa por aqui.
 */
export declare function resolverColeta(rng: Rng, e: EntradaColeta): ResultadoColeta;
