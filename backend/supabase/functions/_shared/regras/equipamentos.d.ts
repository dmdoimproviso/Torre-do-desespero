import type { Atributo, Rng } from "./tipos.js";
import type { Defesas } from "./combate.js";
export declare const ESCADA_DADOS: readonly ["1d4", "1d6", "1d8", "1d10", "1d12", "2d6"];
export type Dado = (typeof ESCADA_DADOS)[number];
export declare function parseDado(d: string): {
    qtd: number;
    faces: number;
};
export declare function mediaDado(d: string): number;
export declare function rolarDado(rng: Rng, d: string): number;
export declare function subirDado(d: Dado, passos: number): Dado;
export type CategoriaArma = "desarmado" | "leve" | "media" | "pesada" | "haste" | "arremesso" | "arco_curto" | "arco_longo" | "besta_pesada" | "foco_magico";
export interface DefinicaoArma {
    dado: Dado;
    maos: 1 | 2;
    alcanceM: number;
    /** Alcance longo (com desvantagem), quando houver. */
    alcanceLongoM?: number;
    req: Partial<Record<Atributo, number>>;
}
export declare const ARMAS_BASE: Record<CategoriaArma, DefinicaoArma>;
export type Qualidade = "comum" | "fina" | "rara" | "epica" | "lendaria";
export declare const PM_QUALIDADE: Record<Qualidade, number>;
export type Propriedade = "rapida" | "alcance" | "versatil" | "arremesso" | "defensiva" | "penetrante" | "brutal" | "elemental";
export declare const CUSTO_PROPRIEDADE: Record<Propriedade, number>;
export type Melhoria = {
    tipo: "afiar" | "precisao" | "penetracao" | "equilibrio";
} | {
    tipo: "propriedade";
    propriedade: Propriedade;
};
export declare const LIMITES_MELHORIA: {
    readonly afiar: 2;
    readonly precisao: 3;
    readonly penetracao: 3;
    readonly equilibrio: 3;
    readonly propriedades: 3;
};
export interface Arma {
    categoria: CategoriaArma;
    /** Andar de forja. */
    rank: number;
    qualidade: Qualidade;
    /** Nível da arma no rank atual (1 a 5). */
    nivel: number;
    melhorias: Melhoria[];
}
/** Marcas para sair do nível n da arma: 5 × n. */
export declare const marcasParaNivelArma: (n: number) => number;
/** PM ganhos: qualidade + 4 por rank já conquistado + (nível − 1). */
export declare function pmGanhos(a: Arma): number;
export declare function pmGastos(melhorias: Melhoria[]): number;
export interface ArmaCalculada {
    dado: Dado;
    mediaDado: number;
    plano: number;
    danoMedio: number;
    precisao: number;
    penetracao: number;
    propriedades: Propriedade[];
    exigencia: Partial<Record<Atributo, number>>;
    alcanceM: number;
    pmGanhos: number;
    pmGastos: number;
    erros: string[];
}
/** dano = dado atual + ⌊0,75 × média do dado × rank⌋. O dano não usa o mod. */
export declare function calcularArma(a: Arma): ArmaCalculada;
/** Rola o dano bruto da arma (antes de crítico e armadura). Em duas mãos, Versátil sobe 1 passo. */
export declare function rolarDanoArma(rng: Rng, a: Arma, duasMaos?: boolean): number;
export type CategoriaArmadura = "leve" | "media" | "pesada" | "magica";
export interface DefinicaoArmadura {
    RF: number;
    RP: number;
    RM: number;
    /** Limite do mod de AGI na Esquiva. */
    limiteModAGI: number;
    reqFOR?: number;
    reqINT?: number;
    pesoKg: number;
}
export declare const ARMADURAS_BASE: Record<CategoriaArmadura, DefinicaoArmadura>;
/** R = R_base × (1 + rank). Com rank igual ao andar, o percentual de redução se mantém. */
export declare function defesasArmadura(categoria: CategoriaArmadura, rank: number, opcoes?: {
    escudo?: boolean;
    cobertura?: string[];
}): Defesas;
export type PecaArmadura = "elmo" | "peitoral" | "braceira" | "calcas" | "botas";
export declare const PECAS_ARMADURA: readonly PecaArmadura[];
/** Fração do valor do conjunto completo que cada peça carrega (soma 100%). */
export declare const FRACAO_PECA: Record<PecaArmadura, number>;
export interface PecaEquipada {
    peca: PecaArmadura;
    categoria: CategoriaArmadura;
    rank: number;
    cobertura?: string[];
}
/**
 * Defesas somando as peças equipadas (categorias podem ser misturadas). O limite do mod de AGI
 * na Esquiva vem do peitoral; sem peitoral, não há limite. O escudo soma +3 RF e +3 RP (rank 0).
 */
export declare function defesasConjunto(pecas: PecaEquipada[], escudo?: {
    rank?: number;
} | null): {
    defesas: Defesas;
    limiteModAGI: number;
};
export type SlotEquipamento = PecaArmadura | "arma_principal" | "arma_adicional" | "escudo";
export declare const MAX_ARMAS_ADICIONAIS = 2;
