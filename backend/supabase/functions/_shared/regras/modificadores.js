import { ATRIBUTOS } from "./tipos.js";
export const modificadorAtivo = (m, agoraS) => m.ate_s === undefined || m.ate_s === null || agoraS === undefined || m.ate_s > agoraS;
/** Atributos efetivos = base + modificadores ativos (mínimo 1). O mod de cada andar é calculado em cima deles. */
export function atributosEfetivos(base, mods, agoraS) {
    const r = { ...base };
    for (const m of mods) {
        if (!modificadorAtivo(m, agoraS))
            continue;
        for (const e of m.efeitos)
            if (ATRIBUTOS.includes(e.atributo))
                r[e.atributo] = (r[e.atributo] ?? 0) + e.valor;
    }
    for (const a of ATRIBUTOS)
        r[a] = Math.max(1, r[a] ?? 1);
    return r;
}
