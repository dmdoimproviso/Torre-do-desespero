import type { Rng } from "./tipos.js";
/** RNG determinístico (mulberry32), útil em testes e simulações. */
export declare function criarRng(seed: number): Rng;
/** Dado de `faces` lados: 1..faces. */
export declare function dado(rng: Rng, faces: number): number;
