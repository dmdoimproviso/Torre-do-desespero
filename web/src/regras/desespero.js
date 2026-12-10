import { ATRIBUTOS } from "./tipos.js";
export const INSTABILIDADE_PADRAO = [
    { desde: 0, faixa: "estavel", efeito: "nenhum" },
    { desde: 25, faixa: "inquieto", efeito: "nao_usa_reacao" },
    { desde: 50, faixa: "volatil", efeito: "ataca_alvo_mais_proximo_1x_por_combate" },
    { desde: 75, faixa: "colapso", efeito: "explode_ao_zerar_25pct_vida_maxima" },
];
export function faixaInstabilidade(desespero, tabela = INSTABILIDADE_PADRAO) {
    const d = Math.min(100, Math.max(0, desespero));
    return [...tabela].sort((a, b) => a.desde - b.desde).filter((l) => d >= l.desde).pop() ?? tabela[0];
}
/** Desespero D (0 a 100): vida e mana × (1 + 0,5 × D/100); atributos listados + ⌊10 × D/100⌋. */
export function escalarMonstro(m, desespero) {
    const D = Math.min(100, Math.max(0, desespero)) / 100;
    const bonusAtributo = Math.floor(10 * D);
    const atributos = { ...m.atributos };
    for (const a of m.atributosDesespero.slice(0, 3))
        atributos[a] += bonusAtributo;
    return {
        vidaMax: Math.floor(m.vidaMax * (1 + 0.5 * D)),
        manaMax: Math.floor(m.manaMax * (1 + 0.5 * D)),
        atributos,
        bonusAtributo,
        multiplicadorPoder: 1 + 0.5 * D,
    };
}
export const poderDeEncontro = (poder, desespero) => poder * (1 + 0.5 * (Math.min(100, Math.max(0, desespero)) / 100));
/** NPC nomeado ou outro jogador causam morte verdadeira; monstros comuns, renascimento. */
export function tipoDeMorte(c) {
    if (c.tipo === "jogador")
        return "verdadeira";
    if (c.tipo === "npc" || c.tipo === "monstro")
        return c.nomeado ? "verdadeira" : "renascimento";
    return "criterio_do_mestre";
}
/** Tabela padrão por número de mortes (o mestre pode sobrescrever). */
export function penalidadesPorMortes(mortes) {
    return {
        desespero: true,
        traco: mortes <= 1 ? "leve" : "normal",
        perdaRecursosMax: mortes >= 2 ? 0.25 : 0,
        perdaEquipamento: mortes >= 4,
        bloqueioHabilidade: mortes >= 6,
    };
}
/** Vida e mana voltam ao máximo; condições são removidas e recargas zeradas. */
export function estadoAoRenascer(vidaMax, manaMax) {
    return { vida: vidaMax, mana: manaMax, condicoes: [], recargas: {} };
}
// ---------- Condições e resistência ----------
export const CONDICOES = {
    queimado: "RES", envenenado: "RES", sangrando: "RES", lento: "RES", enraizado: "RES",
    atordoado: "RES", paralisado: "RES", cego: "RES", enfraquecido: "RES",
    amedrontado: "VON", silenciado: "VON", provocado: "VON", sonolento: "VON", comandado: "VON",
};
export const atributosDeResistencia = () => ATRIBUTOS.filter((a) => a === "RES" || a === "VON");
