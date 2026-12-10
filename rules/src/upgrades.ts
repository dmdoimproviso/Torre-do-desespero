import type { Tier } from "./tipos.js";
import { FATOR_REACAO, TETO_TIER, manaMinima, recargaMinima } from "./constantes.js";
import { TERMOS } from "./termos.js";
import type { Area, Efeito } from "./termos.js";

/**
 * Melhorias de habilidade (uma por nível).
 *   Potência:   dano_10 · alcance_50 · duracao_1 · efeito:<efe_id> · area:<are_id>
 *   Eficiência: mana_10 (−10%, no mínimo −1) · recarga_1   (retorno decrescente: a 3ª rende 50%)
 */
export type UpgradeId = string;

export interface BaseUpgrade {
  tier: Tier;
  reacao: boolean;
  poder0: number;
  /** Dano por alvo no andar 0, sem arredondar. */
  danoBase: number;
  somaP: number;
  /** Produto dos fatores F_área × F_alcance × F_slot × F_estado × (1 − L). */
  den: number;
  /** Mana antes de arredondar, já com o desconto de recarga. */
  manaExato: number;
  recarga0: number;
  alcanceM: number;
  fArea: number;
  efeitos: string[];
  temArea: boolean;
}

export interface ResultadoUpgrades {
  erros: string[];
  poder: number;
  danoBase: number;
  danoContinuoBase: number;
  mana: number;
  recarga: number;
  alcanceM: number;
  duracaoExtra: number;
  efeitosExtras: string[];
  areaExtra?: string;
  fArea: number;
}

export const UPGRADES_SIMPLES: readonly UpgradeId[] = ["dano_10", "alcance_50", "duracao_1", "mana_10", "recarga_1"];

export function aplicarUpgrades(b: BaseUpgrade, upgrades: UpgradeId[]): ResultadoUpgrades {
  const erros: string[] = [];
  let poder = b.poder0;
  let dano = b.danoBase;
  let dot = b.danoBase * b.somaP;
  let manaMult = 1;
  let recargaAdd = 0;
  const reducoes: number[] = [];
  let alcanceM = b.alcanceM;
  let duracaoExtra = 0;
  const efeitosExtras: string[] = [];
  let areaExtra: string | undefined;
  let fArea = b.fArea;
  let nMana = 0;
  let nRecarga = 0;

  const temDuracao = () =>
    [...b.efeitos, ...efeitosExtras].some((id) => {
      const t = TERMOS.get(id) as Efeito | undefined;
      return !!t && (t.duracao !== undefined || (t.P ?? 0) > 0);
    });

  for (const u of upgrades) {
    if (u === "dano_10") {
      dano *= 1.1; dot *= 1.1; poder += 0.1 * b.poder0; manaMult *= 1.08;
    } else if (u === "alcance_50") {
      if (alcanceM <= 0) { erros.push("Alcance +50% não se aplica a alvo próprio."); continue; }
      alcanceM *= 1.5; poder += 0.1 * b.poder0; manaMult *= 1.05;
    } else if (u === "duracao_1") {
      if (!temDuracao()) { erros.push("Duração +1 exige um efeito com duração."); continue; }
      duracaoExtra += 1; poder += 0.1 * b.poder0; manaMult *= 1.05;
    } else if (u === "mana_10") {
      nMana += 1;
    } else if (u === "recarga_1") {
      reducoes.push(nRecarga < 2 ? 1 : 0.5); nRecarga += 1;
    } else if (u.startsWith("efeito:")) {
      const t = TERMOS.get(u.slice(7));
      if (!t || t.categoria !== "EFEITO") { erros.push(`Efeito desconhecido: ${u}`); continue; }
      const ef = t as Efeito;
      if (b.efeitos.includes(ef.id) || efeitosExtras.includes(ef.id)) { erros.push(`${ef.rotulo} já está na habilidade.`); continue; }
      if (b.efeitos.length + efeitosExtras.length >= 2) { erros.push("No máximo 2 efeitos."); continue; }
      if (ef.tierMin > b.tier) { erros.push(`${ef.rotulo} exige tier ${ef.tierMin}.`); continue; }
      const c = ef.C ?? 0;
      const p = ef.P ?? 0;
      poder += (c + dano * p) * b.den;
      dot += dano * p;
      manaMult *= c > 2.5 ? 1.2 : 1.1;
      if (c > 2.5) recargaAdd += 1;
      efeitosExtras.push(ef.id);
    } else if (u.startsWith("area:")) {
      const t = TERMOS.get(u.slice(5));
      if (!t || t.categoria !== "AREA") { erros.push(`Área desconhecida: ${u}`); continue; }
      const ar = t as Area;
      if (b.temArea || areaExtra) { erros.push("A habilidade já tem uma ÁREA."); continue; }
      if (ar.consomeMovimento) { erros.push("Áreas de movimento (Avanço, Salto) não entram como melhoria."); continue; }
      if (ar.fArea <= fArea) { erros.push("A forma já cobre esta área."); continue; }
      poder *= ar.fArea / fArea;
      manaMult *= ar.fArea >= 2 ? 1.3 : 1.15;
      recargaAdd += 1;
      fArea = ar.fArea;
      areaExtra = ar.id;
    } else {
      erros.push(`Melhoria desconhecida: ${u}`);
    }
  }

  const proximoTier = Math.min(4, b.tier + 1) as Tier;
  const teto = TETO_TIER[proximoTier] * (b.reacao ? FATOR_REACAO : 1);
  if (poder > teto + 1e-9) erros.push("A potência passaria do teto do tier seguinte.");

  const recarga = Math.max(recargaMinima(poder), Math.ceil(b.recarga0 + recargaAdd - reducoes.reduce((s, x) => s + x, 0)));
  // Mana −10% (no mínimo −1, para valer também nos custos baixos); a 3ª em diante rende 50%.
  const manaAntes = Math.ceil(b.manaExato * manaMult - 1e-9);
  const passo = Math.max(1, Math.round(0.1 * manaAntes));
  let reducao = 0;
  for (let i = 0; i < nMana; i++) reducao += (i < 2 ? 1 : 0.5) * passo;
  const mana = Math.max(manaMinima(poder), manaAntes - Math.round(reducao));
  return { erros, poder, danoBase: dano, danoContinuoBase: dot, mana, recarga, alcanceM, duracaoExtra, efeitosExtras, areaExtra, fArea };
}

export function rotuloUpgrade(id: UpgradeId): string {
  if (id === "dano_10") return "Dano +10%";
  if (id === "alcance_50") return "Alcance +50%";
  if (id === "duracao_1") return "Duração +1 turno";
  if (id === "mana_10") return "Custo de mana −10%";
  if (id === "recarga_1") return "Recarga −1 turno";
  const t = TERMOS.get(id.slice(id.indexOf(":") + 1));
  if (id.startsWith("efeito:")) return `Efeito: ${t?.rotulo ?? id}`;
  if (id.startsWith("area:")) return `Área: ${t?.rotulo ?? id}`;
  return id;
}
