export declare const ATRIBUTOS: readonly ["FOR", "RES", "FUR", "AGI", "MAN", "SOB", "VON", "CAR", "INT", "CON", "PER"];
export type Atributo = (typeof ATRIBUTOS)[number];
export type Atributos = Record<Atributo, number>;
/** Gerador de números em [0, 1). Injetável para testes e para o servidor. */
export type Rng = () => number;
export type Modo = "normal" | "vantagem" | "desvantagem";
export type Tier = 1 | 2 | 3 | 4;
export type Raridade = "comum" | "incomum" | "rara" | "epica" | "lendaria";
export declare const RARIDADES: readonly Raridade[];
