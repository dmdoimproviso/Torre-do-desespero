import type { Raridade } from "./tipos.js";
export declare const MOEDAS_INICIAIS = 100;
export declare const MOEDAS_POR_KG = 100;
export declare const FRACAO_VENDA = 0.4;
export declare const PRECO_BASE_ITEM: {
    readonly arma_leve: 10;
    readonly arma_media: 20;
    readonly arma_pesada: 35;
    readonly arco: 25;
    readonly foco_magico: 30;
    readonly armadura_leve: 30;
    readonly armadura_media: 60;
    readonly armadura_pesada: 100;
    readonly armadura_magica: 80;
    readonly pocao_comum: 5;
};
export type ItemPreco = keyof typeof PRECO_BASE_ITEM;
export declare const FATOR_RARIDADE_ITEM: Record<Raridade, number>;
export declare const PRECO_MATERIAL_BASE: Record<Raridade, number>;
export declare const SERVICOS_BASE: {
    readonly estalagem: 5;
    readonly tratamento_ferimentos: 8;
    readonly guarda_itens_dia: 1;
};
export type Servico = keyof typeof SERVICOS_BASE;
/** preço = base × fator de raridade × (1 + 0,75 × rank). */
export declare const precoItem: (item: ItemPreco, raridade: Raridade, rank: number) => number;
export declare const precoMaterial: (raridade: Raridade, andar: number) => number;
export declare const precoServico: (servico: Servico, andar: number) => number;
/** Ofício por encomenda: materiais mais 20%. */
export declare const precoEncomenda: (custoMateriais: number) => number;
export declare const precoVenda: (preco: number) => number;
export declare const pesoMoedasKg: (qtd: number) => number;
/** Negociar (teste de CAR bem-sucedido, 1 por mercador por dia): 10% de desconto ou de acréscimo na venda. */
export declare function aplicarNegociacao(preco: number, tipo: "compra" | "venda", sucesso: boolean): number;
export declare function comprar(moedas: number, preco: number): {
    ok: boolean;
    moedas: number;
};
/** Pontos de propriedade e qualidade pela raridade do material; dificuldade da coleta (0 a 3). */
export declare const RARIDADE_MATERIAL: Record<Raridade, {
    dificuldadeColeta: number;
    pontosPropriedade: number;
    tempoCriacaoH: number;
}>;
