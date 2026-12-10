import type { Modo, Rng } from "./tipos.js";
export declare const clamp: (v: number, min: number, max: number) => number;
/** Modificador de atributo no andar do ambiente. */
export declare function mod(valor: number, andar: number): number;
/** P(d20 + bônus >= CD), sem 1 ou 20 naturais especiais. */
export declare function chanceSucesso(bonus: number, cd: number, modo?: Modo): number;
export type FaixaChance = "garantido" | "disputado" | "impossivel";
/** Faixa mostrada ao mestre: Garantido / Disputado / Impossível. */
export declare function faixaChance(bonus: number, cd: number): FaixaChance;
/**
 * Chance de crítico: o dado precisa mostrar a margem (padrão 20) E o teste
 * precisa passar. Teste impossível nunca crita.
 */
export declare function chanceCritico(bonus: number, cd: number, modo?: Modo, margem?: number): number;
export interface ResultadoTeste {
    rolagens: number[];
    dado: number;
    total: number;
    sucesso: boolean;
    critico: boolean;
    chance: number;
}
export declare function resolverTeste(rng: Rng, bonus: number, cd: number, modo?: Modo, margemCritico?: number): ResultadoTeste;
/** CD relativa ao andar: dificuldade 0 (fácil) a 3 (heroica). */
export declare function cdRelativa(dificuldade: number, modReferenciaAndar: number): number;
/** CD de efeitos (condições, controle). */
export declare function cdEfeito(modAtributoConjurador: number, maestria: number): number;
/** Multiplicador de poder por andar: 1 + 0,75 × andar. */
export declare function escalaAndar(andar: number): number;
