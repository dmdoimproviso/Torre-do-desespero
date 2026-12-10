import { ATRIBUTOS } from "./tipos.js";
import { clamp, mod } from "./core.js";
import { dado } from "./rng.js";
const FATOR_PORTE_DESLOCAMENTO = { pequeno: 0.9, medio: 1, grande: 1.2 };
export function modificadores(a, andar) {
    const r = {};
    for (const k of ATRIBUTOS)
        r[k] = mod(a[k], andar);
    return r;
}
/** Fator de porte pelo peso: clamp(sqrt(peso/70), 0,9, 1,3). */
export function fatorPorte(pesoKg) {
    return clamp(Math.sqrt(pesoKg / 70), 0.9, 1.3);
}
/** Vida usa os atributos brutos, não o mod. */
export function vidaMaxima(a, pesoKg, bonus = 0) {
    return 10 + Math.floor(((2 * a.RES + a.VON) / 3) * 3 * fatorPorte(pesoKg)) + bonus;
}
export function manaMaxima(a, bonusNucleo = 0) {
    return Math.floor(1.5 * a.INT + 0.5 * a.VON) + bonusNucleo;
}
/** Esquiva (CA): 10 + mod AGI (limitado pela armadura) + bônus de itens. */
export function esquiva(modAGI, limiteModArmadura = Infinity, bonusItens = 0) {
    return 10 + Math.min(modAGI, limiteModArmadura) + bonusItens;
}
export const cargaMaximaKg = (forca) => forca * 6;
export const sobrecarregado = (carregadoKg, forca) => carregadoKg > (cargaMaximaKg(forca) * 2) / 3;
/** 9 m + 1,5 m × mod AGI, ajustado pelo porte, entre 3 m e 30 m. */
export function deslocamento(modAGI, porte = "medio") {
    return Math.round(clamp((9 + 1.5 * modAGI) * FATOR_PORTE_DESLOCAMENTO[porte], 3, 30) * 100) / 100;
}
export function iniciativa(rng, modAGI) {
    return dado(rng, 20) + modAGI;
}
/** Ordem por iniciativa; desempate por PER e depois por rolagem nova. */
export function ordenarIniciativa(participantes, rng) {
    const sorteio = new Map(participantes.map((p) => [p.id, rng()]));
    return [...participantes].sort((a, b) => b.ini - a.ini || b.per - a.per || (sorteio.get(b.id) ?? 0) - (sorteio.get(a.id) ?? 0));
}
export function statusDerivados(e) {
    const mods = modificadores(e.atributos, e.andar);
    return {
        mods,
        vidaMax: vidaMaxima(e.atributos, e.pesoKg, e.bonusVida ?? 0),
        manaMax: manaMaxima(e.atributos, e.bonusMana ?? 0),
        esquiva: esquiva(mods.AGI, e.limiteModArmadura, e.bonusEsquiva ?? 0),
        cargaMaxKg: cargaMaximaKg(e.atributos.FOR),
        deslocamentoM: deslocamento(mods.AGI, e.porte),
    };
}
/** Peso que o personagem leva consigo: equipado e carregado (mochila), mais as moedas. Guardado não conta. */
export function pesoCarregado(itens, moedas = 0) {
    const itensKg = itens.filter((i) => i.local === "carregado" || i.local === "equipado").reduce((s, i) => s + Number(i.peso_kg) * i.quantidade, 0);
    return Math.round((itensKg + moedas / 100) * 100) / 100;
}
/** Carga máxima = FOR × 6 kg; acima de 2/3 do máximo, sobrecarregado; acima do máximo, não cabe. */
export function situacaoDeCarga(pesoKg, forca) {
    const max = cargaMaximaKg(forca);
    return { pesoKg, maxKg: max, sobrecarregado: pesoKg > (max * 2) / 3, excede: pesoKg > max };
}
