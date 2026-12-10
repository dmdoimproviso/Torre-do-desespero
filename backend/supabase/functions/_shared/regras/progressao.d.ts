import { type Atributo } from "./tipos.js";
export declare const NIVEL_MAX_HABILIDADE = 5;
export declare const marcasParaNivel: (n: number) => number;
export declare const marcasUsoPorCena: (usos: number) => number;
export declare const marcasEstudo: (modINT: number) => number;
export interface ProgressoHabilidade {
    nivel: number;
    marcas: number;
    /** Marcas de estudo já contadas no nível atual (teto de 50% do nível). */
    marcasEstudoNivel: number;
}
/** Adiciona marcas; estudo cobre no máximo 50% das marcas de cada nível e nunca sobe sozinho. */
export declare function adicionarMarcas(p: ProgressoHabilidade, quantidade: number, origem: "uso" | "estudo"): ProgressoHabilidade;
export declare const nivelPersonagem: (objetivosMaioresEEpicos: number) => number;
export declare const maestria: (nivel: number) => number;
export declare const PONTOS_OBJETIVO: {
    readonly menor: 1;
    readonly maior: 3;
    readonly epico: 5;
};
/** No máximo metade dos pontos (arredondada para cima) no mesmo atributo, por objetivo. */
export declare function validarDistribuicaoObjetivo(tipo: keyof typeof PONTOS_OBJETIVO, distribuicao: Partial<Record<Atributo, number>>): string[];
export type Largura = "dominio" | "especializacao" | "foco";
export declare const LARGURAS: Record<Largura, {
    grauMax: number;
    custoPorPasso: number;
    especificidade: number;
}>;
export declare const TETO_BONUS_TOTAL = 8;
export declare const TETO_BONUS_ITEM = 2;
export declare const grauMaximoPorNivel: (nivel: number) => number;
/** 6 pontos na criação, +2 por nível ganho. */
export declare const pontosEspecializacao: (nivel: number) => number;
/** Cada passo de +2 custa o valor da largura. */
export declare const custoEspecializacao: (largura: Largura, grau: number) => number;
export interface Especializacao {
    id: string;
    largura: Largura;
    atributo: Atributo;
    grau: number;
    pai?: string;
    nome?: string;
    /** Marcas de contexto em que vale (todas precisam estar presentes no teste). */
    tags?: string[];
}
/** Especializações do atributo cujas marcas estão todas no contexto do teste. */
export declare function especializacoesAplicaveis(lista: Especializacao[], atributo: Atributo, contexto: string[]): Especializacao[];
export declare function validarEspecializacoes(lista: Especializacao[], nivel: number): string[];
/** Num teste vale só o bônus mais específico entre as especializações aplicáveis. */
export declare function bonusEspecializacao(aplicaveis: Especializacao[], nivel: number): number;
/** Especialização mais bônus de itens, com teto total de +8. */
export declare const bonusTotalTeste: (espec: number, itens: number) => number;
