import { FATOR_REACAO, TETO_TIER, manaMinima, recargaMinima } from "./constantes.js";
import { TERMOS } from "./termos.js";
export const UPGRADES_SIMPLES = ["dano_10", "alcance_50", "duracao_1", "mana_10", "recarga_1"];
export function aplicarUpgrades(b, upgrades) {
    const erros = [];
    let poder = b.poder0;
    let dano = b.danoBase;
    let dot = b.danoBase * b.somaP;
    let manaMult = 1;
    let recargaAdd = 0;
    const reducoes = [];
    let alcanceM = b.alcanceM;
    let duracaoExtra = 0;
    const efeitosExtras = [];
    let areaExtra;
    let fArea = b.fArea;
    let nMana = 0;
    let nRecarga = 0;
    const temDuracao = () => [...b.efeitos, ...efeitosExtras].some((id) => {
        const t = TERMOS.get(id);
        return !!t && (t.duracao !== undefined || (t.P ?? 0) > 0);
    });
    for (const u of upgrades) {
        if (u === "dano_10") {
            dano *= 1.1;
            dot *= 1.1;
            poder += 0.1 * b.poder0;
            manaMult *= 1.08;
        }
        else if (u === "alcance_50") {
            if (alcanceM <= 0) {
                erros.push("Alcance +50% não se aplica a alvo próprio.");
                continue;
            }
            alcanceM *= 1.5;
            poder += 0.1 * b.poder0;
            manaMult *= 1.05;
        }
        else if (u === "duracao_1") {
            if (!temDuracao()) {
                erros.push("Duração +1 exige um efeito com duração.");
                continue;
            }
            duracaoExtra += 1;
            poder += 0.1 * b.poder0;
            manaMult *= 1.05;
        }
        else if (u === "mana_10") {
            nMana += 1;
        }
        else if (u === "recarga_1") {
            reducoes.push(nRecarga < 2 ? 1 : 0.5);
            nRecarga += 1;
        }
        else if (u.startsWith("efeito:")) {
            const t = TERMOS.get(u.slice(7));
            if (!t || t.categoria !== "EFEITO") {
                erros.push(`Efeito desconhecido: ${u}`);
                continue;
            }
            const ef = t;
            if (b.efeitos.includes(ef.id) || efeitosExtras.includes(ef.id)) {
                erros.push(`${ef.rotulo} já está na habilidade.`);
                continue;
            }
            if (b.efeitos.length + efeitosExtras.length >= 2) {
                erros.push("No máximo 2 efeitos.");
                continue;
            }
            if (ef.tierMin > b.tier) {
                erros.push(`${ef.rotulo} exige tier ${ef.tierMin}.`);
                continue;
            }
            const c = ef.C ?? 0;
            const p = ef.P ?? 0;
            poder += (c + dano * p) * b.den;
            dot += dano * p;
            manaMult *= c > 2.5 ? 1.2 : 1.1;
            if (c > 2.5)
                recargaAdd += 1;
            efeitosExtras.push(ef.id);
        }
        else if (u.startsWith("area:")) {
            const t = TERMOS.get(u.slice(5));
            if (!t || t.categoria !== "AREA") {
                erros.push(`Área desconhecida: ${u}`);
                continue;
            }
            const ar = t;
            if (b.temArea || areaExtra) {
                erros.push("A habilidade já tem uma ÁREA.");
                continue;
            }
            if (ar.consomeMovimento) {
                erros.push("Áreas de movimento (Avanço, Salto) não entram como melhoria.");
                continue;
            }
            if (ar.fArea <= fArea) {
                erros.push("A forma já cobre esta área.");
                continue;
            }
            poder *= ar.fArea / fArea;
            manaMult *= ar.fArea >= 2 ? 1.3 : 1.15;
            recargaAdd += 1;
            fArea = ar.fArea;
            areaExtra = ar.id;
        }
        else {
            erros.push(`Melhoria desconhecida: ${u}`);
        }
    }
    const proximoTier = Math.min(4, b.tier + 1);
    const teto = TETO_TIER[proximoTier] * (b.reacao ? FATOR_REACAO : 1);
    if (poder > teto + 1e-9)
        erros.push("A potência passaria do teto do tier seguinte.");
    const recarga = Math.max(recargaMinima(poder), Math.ceil(b.recarga0 + recargaAdd - reducoes.reduce((s, x) => s + x, 0)));
    // Mana −10% (no mínimo −1, para valer também nos custos baixos); a 3ª em diante rende 50%.
    const manaAntes = Math.ceil(b.manaExato * manaMult - 1e-9);
    const passo = Math.max(1, Math.round(0.1 * manaAntes));
    let reducao = 0;
    for (let i = 0; i < nMana; i++)
        reducao += (i < 2 ? 1 : 0.5) * passo;
    const mana = Math.max(manaMinima(poder), manaAntes - Math.round(reducao));
    return { erros, poder, danoBase: dano, danoContinuoBase: dot, mana, recarga, alcanceM, duracaoExtra, efeitosExtras, areaExtra, fArea };
}
export function rotuloUpgrade(id) {
    if (id === "dano_10")
        return "Dano +10%";
    if (id === "alcance_50")
        return "Alcance +50%";
    if (id === "duracao_1")
        return "Duração +1 turno";
    if (id === "mana_10")
        return "Custo de mana −10%";
    if (id === "recarga_1")
        return "Recarga −1 turno";
    const t = TERMOS.get(id.slice(id.indexOf(":") + 1));
    if (id.startsWith("efeito:"))
        return `Efeito: ${t?.rotulo ?? id}`;
    if (id.startsWith("area:"))
        return `Área: ${t?.rotulo ?? id}`;
    return id;
}
