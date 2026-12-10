import type { Modo, Rng } from "./tipos.js";
import type { FaixaChance } from "./core.js";
/**
 * Fórmulas de dados e testes.
 *
 * Dados:      NdM  (d20, 2d6, d%)      modificadores, em qualquer ordem:
 *             kh/kl[n] mantém os maiores/menores · dh/dl[n] descarta os maiores/menores
 *             ! explode no máximo (até 10 vezes por dado) · r[n] rerrola uma vez quem tirou n ou menos
 *             contagem de sucessos: >=n  <=n  >n  <n  =n   (ex.: 5d6>=5)
 * Contas:     + - * /  parênteses · floor() ceil() round() abs() min() max()
 * Variáveis:  @FOR, @modFOR, @maestria, @nivel, @andar, @esp ... (valores da ficha, informados por quem chama)
 * Repetição:  N#fórmula  (ex.: 11#5d4dl1 rola a fórmula 11 vezes)
 */
export interface DadoRolado {
    valor: number;
    descartado: boolean;
    explodiu?: boolean;
    rerrolado?: boolean;
}
export interface GrupoRolado {
    notacao: string;
    dados: DadoRolado[];
    total: number;
    /** Só nos grupos de contagem de sucessos. */
    sucessos?: number;
}
export interface Repeticao {
    total: number;
    grupos: GrupoRolado[];
}
export type ResultadoFormula = {
    ok: true;
    formula: string;
    repeticoes: Repeticao[];
    lista: boolean;
    total: number;
    variaveis: Record<string, number>;
} | {
    ok: false;
    erro: string;
};
export declare const LIMITES: {
    readonly dadosPorGrupo: 200;
    readonly lados: 1000;
    readonly grupos: 20;
    readonly repeticoes: 50;
    readonly comprimento: 200;
    readonly explosoes: 10;
};
/** Confere a fórmula sem rolar: devolve as variáveis que ela usa. */
export declare function validarFormula(formula: string): {
    ok: true;
    variaveis: string[];
    repeticoes: number;
} | {
    ok: false;
    erro: string;
};
/** Rola a fórmula; `variaveis` traz os valores de @nome (ficha, andar, especialização). */
export declare function rolarFormula(rng: Rng, formula: string, variaveis?: Record<string, number>): ResultadoFormula;
export type Dificuldade = "facil" | "media" | "dificil" | "heroica";
export declare const DIFICULDADES: Record<Dificuldade, {
    indice: number;
    rotulo: string;
}>;
/** CD de uma dificuldade relativa: 10 + 5 × nível + mod de referência do andar. */
export declare const cdDaDificuldade: (d: Dificuldade, modReferencia?: number) => number;
export interface ComponenteTeste {
    nome: string;
    valor: number;
}
export interface EntradaTesteDetalhado {
    componentes: ComponenteTeste[];
    /** Sem CD, o teste só mostra o total. */
    cd?: number;
    modo?: Modo;
    margemCritico?: number;
}
export interface ResultadoTesteDetalhado {
    dados: number[];
    dado: number;
    componentes: ComponenteTeste[];
    bonus: number;
    total: number;
    modo: Modo;
    cd?: number;
    sucesso?: boolean;
    critico?: boolean;
    natural20: boolean;
    chance?: number;
    chanceCritico?: number;
    faixa?: FaixaChance;
}
/** d20 + os componentes (mod, maestria, especialização, extra). Crítico: 20 que também passa; sem CD só se vê o 20 natural. */
export declare function rolarTesteDetalhado(rng: Rng, e: EntradaTesteDetalhado): ResultadoTesteDetalhado;
