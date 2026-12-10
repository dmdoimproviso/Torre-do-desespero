import type { Tier } from "./tipos.js";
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
export declare const UPGRADES_SIMPLES: readonly UpgradeId[];
export declare function aplicarUpgrades(b: BaseUpgrade, upgrades: UpgradeId[]): ResultadoUpgrades;
export declare function rotuloUpgrade(id: UpgradeId): string;
