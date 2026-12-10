import type { Atributo, Rng } from "./tipos.js";
import { dado } from "./rng.js";
import type { CategoriaArma } from "./equipamentos.js";

/** Mão limpa: 1d4 × FOR ÷ 10, arredondado para baixo, mínimo 1. FOR bruta acompanha o andar. */
export function danoDesarmado(rng: Rng, forca: number): number {
  return Math.max(1, Math.floor((dado(rng, 4) * forca) / 10));
}
export const mediaDesarmado = (forca: number): number => (2.5 * forca) / 10;

/** Atributo do teste de acerto: FOR sem arma, INT com foco mágico, MAN com as demais armas. */
export function atributoDeAtaque(categoria?: CategoriaArma | null): Extract<Atributo, "FOR" | "MAN" | "INT"> {
  if (!categoria || categoria === "desarmado") return "FOR";
  if (categoria === "foco_magico") return "INT";
  return "MAN";
}

const FAMILIA: Partial<Record<CategoriaArma, string[]>> = {
  desarmado: ["desarmado", "corpo_a_corpo"],
  leve: ["corpo_a_corpo"], media: ["corpo_a_corpo"], pesada: ["corpo_a_corpo"], haste: ["corpo_a_corpo", "haste"],
  arremesso: ["arremesso", "distancia"],
  arco_curto: ["arco", "distancia"], arco_longo: ["arco", "distancia"], besta_pesada: ["besta", "distancia"],
  foco_magico: ["foco", "magia", "distancia"],
};

/** Marcas de contexto do ataque, para achar a especialização que vale no teste. */
export function tagsDeAtaque(categoria?: CategoriaArma | null, tipoDano?: string): string[] {
  const cat = categoria ?? "desarmado";
  const tags = new Set<string>(["ataque_basico", ...(cat === "desarmado" ? [] : ["arma"]), cat, ...(FAMILIA[cat] ?? [])]);
  if (tipoDano) tags.add(tipoDano.replace("magico:", ""));
  return [...tags];
}
