import { type Atributo, type Atributos, type Rng } from "./tipos.js";
export type PorteCriatura = "pequeno" | "medio" | "grande";
export declare function modificadores(a: Atributos, andar: number): Record<Atributo, number>;
/** Fator de porte pelo peso: clamp(sqrt(peso/70), 0,9, 1,3). */
export declare function fatorPorte(pesoKg: number): number;
/** Vida usa os atributos brutos, não o mod. */
export declare function vidaMaxima(a: Atributos, pesoKg: number, bonus?: number): number;
export declare function manaMaxima(a: Atributos, bonusNucleo?: number): number;
/** Esquiva (CA): 10 + mod AGI (limitado pela armadura) + bônus de itens. */
export declare function esquiva(modAGI: number, limiteModArmadura?: number, bonusItens?: number): number;
export declare const cargaMaximaKg: (forca: number) => number;
export declare const sobrecarregado: (carregadoKg: number, forca: number) => boolean;
/** 9 m + 1,5 m × mod AGI, ajustado pelo porte, entre 3 m e 30 m. */
export declare function deslocamento(modAGI: number, porte?: PorteCriatura): number;
export declare function iniciativa(rng: Rng, modAGI: number): number;
export interface Participante {
    id: string;
    ini: number;
    per: number;
}
/** Ordem por iniciativa; desempate por PER e depois por rolagem nova. */
export declare function ordenarIniciativa(participantes: Participante[], rng: Rng): Participante[];
export interface EntradaStatus {
    atributos: Atributos;
    pesoKg: number;
    andar: number;
    porte?: PorteCriatura;
    bonusVida?: number;
    bonusMana?: number;
    limiteModArmadura?: number;
    bonusEsquiva?: number;
}
export declare function statusDerivados(e: EntradaStatus): {
    mods: Record<"FOR" | "RES" | "FUR" | "AGI" | "MAN" | "SOB" | "VON" | "CAR" | "INT" | "CON" | "PER", number>;
    vidaMax: number;
    manaMax: number;
    esquiva: number;
    cargaMaxKg: number;
    deslocamentoM: number;
};
export interface ItemDePeso {
    peso_kg: number;
    quantidade: number;
    local: string;
}
/** Peso que o personagem leva consigo: equipado e carregado (mochila), mais as moedas. Guardado não conta. */
export declare function pesoCarregado(itens: ItemDePeso[], moedas?: number): number;
/** Carga máxima = FOR × 6 kg; acima de 2/3 do máximo, sobrecarregado; acima do máximo, não cabe. */
export declare function situacaoDeCarga(pesoKg: number, forca: number): {
    pesoKg: number;
    maxKg: number;
    sobrecarregado: boolean;
    excede: boolean;
};
