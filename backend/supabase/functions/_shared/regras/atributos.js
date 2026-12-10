import { ATRIBUTOS } from "./tipos.js";
import { dado } from "./rng.js";
/** 5d4 descartando o menor dado (valor final: 4 a 16). */
export function rolarAtributoInicial(rng) {
    const dados = Array.from({ length: 5 }, () => dado(rng, 4));
    const descartado = Math.min(...dados);
    const soma = dados.reduce((a, b) => a + b, 0);
    return { dados, descartado, valor: soma - descartado };
}
/** 11 rolagens de 5d4dl1, uma por atributo (11#5d4dl1). */
export function rolarAtributosIniciais(rng) {
    return Array.from({ length: ATRIBUTOS.length }, () => rolarAtributoInicial(rng));
}
/** Distribui os 11 valores rolados na ordem escolhida pelo jogador. */
export function distribuirAtributos(valores, ordem) {
    if (valores.length !== ATRIBUTOS.length || ordem.length !== ATRIBUTOS.length) {
        throw new Error("São necessários 11 valores e 11 atributos.");
    }
    if (new Set(ordem).size !== ATRIBUTOS.length)
        throw new Error("Atributos repetidos na distribuição.");
    const resultado = {};
    ordem.forEach((atributo, i) => {
        resultado[atributo] = valores[i];
    });
    return resultado;
}
