import { escalaAndar } from "./core.js";
export const MOEDAS_INICIAIS = 100;
export const MOEDAS_POR_KG = 100;
export const FRACAO_VENDA = 0.4;
export const PRECO_BASE_ITEM = {
    arma_leve: 10, arma_media: 20, arma_pesada: 35, arco: 25, foco_magico: 30,
    armadura_leve: 30, armadura_media: 60, armadura_pesada: 100, armadura_magica: 80, pocao_comum: 5,
};
export const FATOR_RARIDADE_ITEM = { comum: 1, incomum: 3, rara: 10, epica: 30, lendaria: 100 };
export const PRECO_MATERIAL_BASE = { comum: 1, incomum: 5, rara: 25, epica: 100, lendaria: 500 };
export const SERVICOS_BASE = { estalagem: 5, tratamento_ferimentos: 8, guarda_itens_dia: 1 };
/** preço = base × fator de raridade × (1 + 0,75 × rank). */
export const precoItem = (item, raridade, rank) => Math.round(PRECO_BASE_ITEM[item] * FATOR_RARIDADE_ITEM[raridade] * escalaAndar(rank));
export const precoMaterial = (raridade, andar) => Math.round(PRECO_MATERIAL_BASE[raridade] * escalaAndar(andar));
export const precoServico = (servico, andar) => Math.round(SERVICOS_BASE[servico] * escalaAndar(andar));
/** Ofício por encomenda: materiais mais 20%. */
export const precoEncomenda = (custoMateriais) => Math.ceil(custoMateriais * 1.2);
export const precoVenda = (preco) => Math.floor(preco * FRACAO_VENDA);
export const pesoMoedasKg = (qtd) => qtd / MOEDAS_POR_KG;
/** Negociar (teste de CAR bem-sucedido, 1 por mercador por dia): 10% de desconto ou de acréscimo na venda. */
export function aplicarNegociacao(preco, tipo, sucesso) {
    if (!sucesso)
        return preco;
    return tipo === "compra" ? Math.floor(preco * 0.9) : Math.floor(preco * 1.1);
}
export function comprar(moedas, preco) {
    return moedas >= preco ? { ok: true, moedas: moedas - preco } : { ok: false, moedas };
}
/** Pontos de propriedade e qualidade pela raridade do material; dificuldade da coleta (0 a 3). */
export const RARIDADE_MATERIAL = {
    comum: { dificuldadeColeta: 0, pontosPropriedade: 0, tempoCriacaoH: 2 },
    incomum: { dificuldadeColeta: 1, pontosPropriedade: 1, tempoCriacaoH: 8 },
    rara: { dificuldadeColeta: 2, pontosPropriedade: 2, tempoCriacaoH: 24 },
    epica: { dificuldadeColeta: 3, pontosPropriedade: 3, tempoCriacaoH: 72 },
    lendaria: { dificuldadeColeta: 3, pontosPropriedade: 4, tempoCriacaoH: 168 },
};
