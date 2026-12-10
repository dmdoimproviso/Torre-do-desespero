import { clamp } from "./core.js";
export const TETO_REDUCAO = 0.75;
/** K = 10 × (1 + andar). */
export const kArmadura = (andar) => 10 * (1 + andar);
export function reducao(R, andar) {
    if (R <= 0)
        return 0;
    return Math.min(TETO_REDUCAO, R / (R + kArmadura(andar)));
}
export function defesaContra(d, tipo) {
    if (tipo === "impacto")
        return d.RF;
    if (tipo === "cortante" || tipo === "perfurante")
        return d.RP;
    if (tipo === "verdadeiro")
        return 0;
    const elemento = tipo.slice("magico:".length);
    return d.cobertura?.includes(elemento) ? d.RM : d.RM * 0.5;
}
/** Crítico ×1,5 antes da armadura; arredonda para baixo; mínimo 1 num acerto. */
export function danoFinal(e) {
    if (e.bruto <= 0)
        return 0;
    const bruto = e.bruto * (e.critico ? 1.5 : 1);
    const R = defesaContra(e.defesas, e.tipo) * (1 - clamp(e.penetracao ?? 0, 0, 1));
    return Math.max(1, Math.floor(bruto * (1 - reducao(R, e.andar))));
}
/** Dano dividido em tipos (ex.: golpe marcial com composição: 50% físico, 50% elemental). */
export function danoDividido(partes, defesas, andar, extra = {}) {
    const soma = partes.reduce((s, p) => s + danoFinal({ ...p, defesas, andar, ...extra }), 0);
    return soma;
}
const OPOSTOS = { fogo: "agua", agua: "fogo", terra: "ar", ar: "terra", luz: "trevas", trevas: "luz" };
/** +25% contra alvo com núcleo oposto. */
export function multiplicadorElemental(elementoAtaque, elementoAlvo) {
    return elementoAlvo !== undefined && OPOSTOS[elementoAtaque] === elementoAlvo ? 1.25 : 1;
}
/** Bônus de Esquiva; `null` significa que o alvo não pode ser escolhido diretamente. */
export function bonusCobertura(c) {
    switch (c) {
        case "nenhuma": return 0;
        case "parcial": return 2;
        case "tres_quartos": return 5;
        case "total": return null;
    }
}
/** Entre o alcance normal e o dobro há desvantagem; além disso é impossível. */
export function situacaoAlcance(distanciaM, alcanceNormalM) {
    if (distanciaM <= alcanceNormalM)
        return "normal";
    return distanciaM <= alcanceNormalM * 2 ? "desvantagem" : "impossivel";
}
