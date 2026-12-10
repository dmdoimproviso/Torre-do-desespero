import type { Tier } from "./tipos.js";
import { type Categoria } from "./termos.js";
import { FATOR_REACAO, RECARGA_PADRAO, TETO_CREDITO_LIMITACAO, TETO_TIER, TRAVA_DANO, manaMinima, recargaMinima } from "./constantes.js";
import type { UpgradeId } from "./upgrades.js";
export { FATOR_REACAO, RECARGA_PADRAO, TETO_CREDITO_LIMITACAO, TETO_TIER, TRAVA_DANO, manaMinima, recargaMinima };
export interface EntradaHabilidade {
    termos: string[];
    tier: Tier;
    andarCriacao?: number;
    /** 0,5 a 1 (padrão 1). */
    intensidade?: number;
    recarga?: number;
    /** Melhorias já escolhidas (ver upgrades.ts). */
    upgrades?: UpgradeId[];
    /** Termos que o personagem pode usar (pool da ficha). Sem pool, qualquer termo vale. */
    pool?: ReadonlySet<string>;
}
export interface TipoDanoParte {
    tipo: string;
    fracao: number;
}
export interface HabilidadeCompilada {
    valida: boolean;
    erros: string[];
    tier?: Tier;
    slot?: "acao" | "reacao" | "acao+movimento";
    papeis?: string[];
    papel?: string;
    complexidade?: number;
    assinatura?: string;
    atributoAcerto?: "MAN" | "INT";
    resultado?: "dano" | "absorcao" | "zona";
    /** Atinge vários alvos (fator de área acima de 1): uma rolagem contra a Esquiva de cada alvo. */
    area?: boolean;
    poder?: number;
    /** Dano por alvo (ou absorção) no andar 0, sem arredondar. */
    danoBase?: number;
    /** Dano final no andar de criação, arredondado. */
    dano?: number;
    danoContinuo?: number;
    tiposDano?: TipoDanoParte[];
    penetracao?: number;
    mana?: number;
    recarga?: number;
    manutencaoMana?: number;
    preparoTurnos?: number;
    danoPorMana?: number;
    danoPorTurno?: number;
    vidaMuralha?: number;
    testes?: Array<{
        efeito: string;
        teste: "RES" | "VON" | null;
    }>;
    /** Marcas de contexto para especializações (ex.: arma, fogo, marcial). */
    tags?: string[];
    alcanceM?: number;
    duracaoExtra?: number;
    efeitosExtras?: string[];
    areaExtra?: string;
    recargaMinima?: number;
    manaMinima?: number;
    upgradesAplicados?: string[];
}
/** Marcas de contexto da habilidade, usadas para achar a especialização que vale no teste. */
export declare function tagsDeHabilidade(ids: string[]): string[];
/** Valida a composição de termos (quantidades, tier, conflitos, pool). */
export declare function validarTermos(ids: string[], tier: Tier, pool?: ReadonlySet<string>): string[];
/** Compila termos em poder, dano, mana e recarga (fórmulas da seção 8.18). */
export declare function compilarHabilidade(entrada: EntradaHabilidade): HabilidadeCompilada;
/** Quase-duplicata: coincide em 3 dos 4 campos da assinatura (forma, composição, efeito, área). */
export declare function quaseDuplicata(a: string, b: string): boolean;
/** Variações: troca um termo por vez de uma categoria permitida pelo pool. */
export declare function variacoes(base: EntradaHabilidade, categoria: Exclude<Categoria, "FORMA">, candidatos: string[]): Array<{
    termos: string[];
    resultado: HabilidadeCompilada;
}>;
export interface OpcaoUpgrade {
    id: UpgradeId;
    rotulo: string;
    tipo: "potencia" | "eficiencia";
    previa: {
        dano: number;
        danoContinuo: number;
        mana: number;
        recarga: number;
        poder: number;
        alcanceM: number;
    };
}
/**
 * Melhorias que o sistema recomenda ao mestre para o próximo nível: só entram as que
 * compilam dentro das regras (teto do tier seguinte, mínimos de mana e recarga) e,
 * no caso de eficiência, as que de fato melhoram algo.
 */
export declare function sugerirUpgrades(entrada: EntradaHabilidade, pool?: ReadonlySet<string>): OpcaoUpgrade[];
