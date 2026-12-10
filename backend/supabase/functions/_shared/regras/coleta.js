import { cdRelativa } from "./core.js";
import { dado } from "./rng.js";
import { RARIDADE_MATERIAL } from "./economia.js";
/**
 * Matéria-prima (plantas, minérios, madeira, partes de animal): teste contra a dificuldade da raridade.
 * Sucesso rende 1; margem de 5 ou mais, +1; crítico (20 que passa), +1. Sem experiência no ofício,
 * a quantidade cai pela metade (mínimo 1) e o material sai bruto. Espólio simples não passa por aqui.
 */
export function resolverColeta(rng, e) {
    const cd = cdRelativa(RARIDADE_MATERIAL[e.raridade].dificuldadeColeta, e.modReferencia ?? 0);
    const d = dado(rng, 20);
    const total = d + e.bonus;
    const sucesso = total >= cd;
    const critico = sucesso && d >= 20;
    if (!sucesso)
        return { sucesso, critico: false, quantidade: 0, qualidade: e.experiente ? "maestria" : "bruta", cd, dado: d, total };
    let q = 1 + (total - cd >= 5 ? 1 : 0) + (critico ? 1 : 0);
    if (!e.experiente)
        q = Math.max(1, Math.floor(q / 2));
    return { sucesso, critico, quantidade: q, qualidade: e.experiente ? "maestria" : "bruta", cd, dado: d, total };
}
