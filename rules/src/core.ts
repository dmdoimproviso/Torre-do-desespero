import type { Modo, Rng } from "./tipos.js";
import { dado } from "./rng.js";

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Modificador de atributo no andar do ambiente. */
export function mod(valor: number, andar: number): number {
  return Math.floor((valor - 10 - 10 * andar) / 2);
}

/** P(d20 + bônus >= CD), sem 1 ou 20 naturais especiais. */
export function chanceSucesso(bonus: number, cd: number, modo: Modo = "normal"): number {
  const p = clamp((21 + bonus - cd) / 20, 0, 1);
  if (modo === "vantagem") return 1 - (1 - p) ** 2;
  if (modo === "desvantagem") return p * p;
  return p;
}

export type FaixaChance = "garantido" | "disputado" | "impossivel";

/** Faixa mostrada ao mestre: Garantido / Disputado / Impossível. */
export function faixaChance(bonus: number, cd: number): FaixaChance {
  const p = chanceSucesso(bonus, cd);
  if (p === 0) return "impossivel";
  if (p === 1) return "garantido";
  return "disputado";
}

/**
 * Chance de crítico: o dado precisa mostrar a margem (padrão 20) E o teste
 * precisa passar. Teste impossível nunca crita.
 */
export function chanceCritico(bonus: number, cd: number, modo: Modo = "normal", margem = 20): number {
  const facesNecessarias = Math.max(margem, cd - bonus, 1);
  const p = clamp((21 - facesNecessarias) / 20, 0, 1);
  if (modo === "vantagem") return 1 - (1 - p) ** 2;
  if (modo === "desvantagem") return p * p;
  return p;
}

export interface ResultadoTeste {
  rolagens: number[];
  dado: number;
  total: number;
  sucesso: boolean;
  critico: boolean;
  chance: number;
}

export function resolverTeste(rng: Rng, bonus: number, cd: number, modo: Modo = "normal", margemCritico = 20): ResultadoTeste {
  const rolagens = [dado(rng, 20)];
  if (modo !== "normal") rolagens.push(dado(rng, 20));
  const escolhido =
    modo === "vantagem" ? Math.max(...rolagens) : modo === "desvantagem" ? Math.min(...rolagens) : rolagens[0]!;
  const total = escolhido + bonus;
  const sucesso = total >= cd;
  return {
    rolagens,
    dado: escolhido,
    total,
    sucesso,
    critico: sucesso && escolhido >= margemCritico,
    chance: chanceSucesso(bonus, cd, modo),
  };
}

/** CD relativa ao andar: dificuldade 0 (fácil) a 3 (heroica). */
export function cdRelativa(dificuldade: number, modReferenciaAndar: number): number {
  return 10 + dificuldade * 5 + modReferenciaAndar;
}

/** CD de efeitos (condições, controle). */
export function cdEfeito(modAtributoConjurador: number, maestria: number): number {
  return 8 + modAtributoConjurador + maestria;
}

/** Multiplicador de poder por andar: 1 + 0,75 × andar. */
export function escalaAndar(andar: number): number {
  return 1 + 0.75 * andar;
}
