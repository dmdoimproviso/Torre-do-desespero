export type QualidadeDescanso = "viagem" | "parado" | "abrigo" | "sono";
export declare const MULT_DESCANSO: Record<QualidadeDescanso, number>;
export declare const TAXA_HORA: {
    readonly vida: 0.04;
    readonly mana: 0.15;
};
export declare const TETO_BONUS_REGEN = 0.5;
/** Mana por turno em combate: max(1, ⌊4% do máximo⌋ + ⌊mod VON / 2⌋), teto de 15% do máximo. */
export declare function manaPorTurno(manaMax: number, modVON: number): number;
/** Meditar (ação): 15% do máximo + mod VON. */
export declare function meditar(manaMax: number, modVON: number): number;
export declare const fatorPessoal: (modAtributo: number) => number;
export interface EstadoRegen {
    vida: number;
    mana: number;
    restoVida: number;
    restoMana: number;
}
export interface EntradaRegen {
    vidaMax: number;
    manaMax: number;
    modRES: number;
    modVON: number;
    horas: number;
    qualidade: QualidadeDescanso;
    /** Bônus de itens, habilidades e núcleos (limitado a +50%). */
    bonusVida?: number;
    bonusMana?: number;
    semSuprimentos?: boolean;
}
export declare const estaFerido: (vida: number, vidaMax: number) => boolean;
/** Regeneração fora de combate, hora a hora (o estado Ferido pode mudar durante o descanso). */
export declare function regenerarFora(inicial: EstadoRegen, e: EntradaRegen): EstadoRegen;
/** Tratamento de Ferido (teste de Medicina bem-sucedido): cura 10% da vida máxima. */
export declare function tratarFerido(vida: number, vidaMax: number): number;
