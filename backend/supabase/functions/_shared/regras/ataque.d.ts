import type { Atributo, Rng } from "./tipos.js";
import type { CategoriaArma } from "./equipamentos.js";
/** Mão limpa: 1d4 × FOR ÷ 10, arredondado para baixo, mínimo 1. FOR bruta acompanha o andar. */
export declare function danoDesarmado(rng: Rng, forca: number): number;
export declare const mediaDesarmado: (forca: number) => number;
/** Atributo do teste de acerto: FOR sem arma, INT com foco mágico, MAN com as demais armas. */
export declare function atributoDeAtaque(categoria?: CategoriaArma | null): Extract<Atributo, "FOR" | "MAN" | "INT">;
/** Marcas de contexto do ataque, para achar a especialização que vale no teste. */
export declare function tagsDeAtaque(categoria?: CategoriaArma | null, tipoDano?: string): string[];
