import { type Atributo, type Atributos, type Rng } from "./tipos.js";
export interface RolagemAtributo {
    dados: number[];
    descartado: number;
    valor: number;
}
/** 5d4 descartando o menor dado (valor final: 4 a 16). */
export declare function rolarAtributoInicial(rng: Rng): RolagemAtributo;
/** 11 rolagens de 5d4dl1, uma por atributo (11#5d4dl1). */
export declare function rolarAtributosIniciais(rng: Rng): RolagemAtributo[];
/** Distribui os 11 valores rolados na ordem escolhida pelo jogador. */
export declare function distribuirAtributos(valores: number[], ordem: readonly Atributo[]): Atributos;
