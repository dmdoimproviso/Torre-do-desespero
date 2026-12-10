import type { Rng } from "./tipos.js";

/** RNG determinístico (mulberry32), útil em testes e simulações. */
export function criarRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dado de `faces` lados: 1..faces. */
export function dado(rng: Rng, faces: number): number {
  return 1 + Math.floor(rng() * faces);
}
