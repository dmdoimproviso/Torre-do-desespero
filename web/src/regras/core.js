import { dado } from "./rng.js";
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
/** Modificador de atributo no andar do ambiente. */
export function mod(valor, andar) {
    return Math.floor((valor - 10 - 10 * andar) / 2);
}
/** P(d20 + bônus >= CD), sem 1 ou 20 naturais especiais. */
export function chanceSucesso(bonus, cd, modo = "normal") {
    const p = clamp((21 + bonus - cd) / 20, 0, 1);
    if (modo === "vantagem")
        return 1 - (1 - p) ** 2;
    if (modo === "desvantagem")
        return p * p;
    return p;
}
/** Faixa mostrada ao mestre: Garantido / Disputado / Impossível. */
export function faixaChance(bonus, cd) {
    const p = chanceSucesso(bonus, cd);
    if (p === 0)
        return "impossivel";
    if (p === 1)
        return "garantido";
    return "disputado";
}
/**
 * Chance de crítico: o dado precisa mostrar a margem (padrão 20) E o teste
 * precisa passar. Teste impossível nunca crita.
 */
export function chanceCritico(bonus, cd, modo = "normal", margem = 20) {
    const facesNecessarias = Math.max(margem, cd - bonus, 1);
    const p = clamp((21 - facesNecessarias) / 20, 0, 1);
    if (modo === "vantagem")
        return 1 - (1 - p) ** 2;
    if (modo === "desvantagem")
        return p * p;
    return p;
}
export function resolverTeste(rng, bonus, cd, modo = "normal", margemCritico = 20) {
    const rolagens = [dado(rng, 20)];
    if (modo !== "normal")
        rolagens.push(dado(rng, 20));
    const escolhido = modo === "vantagem" ? Math.max(...rolagens) : modo === "desvantagem" ? Math.min(...rolagens) : rolagens[0];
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
export function cdRelativa(dificuldade, modReferenciaAndar) {
    return 10 + dificuldade * 5 + modReferenciaAndar;
}
/** CD de efeitos (condições, controle). */
export function cdEfeito(modAtributoConjurador, maestria) {
    return 8 + modAtributoConjurador + maestria;
}
/** Multiplicador de poder por andar: 1 + 0,75 × andar. */
export function escalaAndar(andar) {
    return 1 + 0.75 * andar;
}
