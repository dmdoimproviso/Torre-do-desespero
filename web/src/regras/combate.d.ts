export type TipoDano = "impacto" | "cortante" | "perfurante" | `magico:${string}` | "verdadeiro";
export interface Defesas {
    /** Resistência física (impacto). */
    RF: number;
    /** Resistência a perfurações (cortante e perfurante). */
    RP: number;
    /** Resistência mágica genérica (vale 50% contra elementos não cobertos). */
    RM: number;
    /** Elementos que o item cobre por completo. */
    cobertura?: string[];
}
export declare const TETO_REDUCAO = 0.75;
/** K = 10 × (1 + andar). */
export declare const kArmadura: (andar: number) => number;
export declare function reducao(R: number, andar: number): number;
export declare function defesaContra(d: Defesas, tipo: TipoDano): number;
export interface EntradaDano {
    bruto: number;
    tipo: TipoDano;
    defesas: Defesas;
    andar: number;
    /** Fração da R ignorada (0 a 1). */
    penetracao?: number;
    critico?: boolean;
}
/** Crítico ×1,5 antes da armadura; arredonda para baixo; mínimo 1 num acerto. */
export declare function danoFinal(e: EntradaDano): number;
export interface ParteDano {
    bruto: number;
    tipo: TipoDano;
}
/** Dano dividido em tipos (ex.: golpe marcial com composição: 50% físico, 50% elemental). */
export declare function danoDividido(partes: ParteDano[], defesas: Defesas, andar: number, extra?: {
    penetracao?: number;
    critico?: boolean;
}): number;
/** +25% contra alvo com núcleo oposto. */
export declare function multiplicadorElemental(elementoAtaque: string, elementoAlvo?: string): number;
export type Cobertura = "nenhuma" | "parcial" | "tres_quartos" | "total";
/** Bônus de Esquiva; `null` significa que o alvo não pode ser escolhido diretamente. */
export declare function bonusCobertura(c: Cobertura): number | null;
export type SituacaoAlcance = "normal" | "desvantagem" | "impossivel";
/** Entre o alcance normal e o dobro há desvantagem; além disso é impossível. */
export declare function situacaoAlcance(distanciaM: number, alcanceNormalM: number): SituacaoAlcance;
