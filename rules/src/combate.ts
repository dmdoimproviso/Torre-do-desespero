import { clamp } from "./core.js";

export type TipoDano = "impacto" | "cortante" | "perfurante" | `magico:${string}` | "verdadeiro";

export interface Defesas {
  /** Resistência física (impacto). */
  RF: number;
  /** Resistência a perfurações (cortante e perfurante). */
  RP: number;
  /** Resistência mágica genérica (vale 50% contra elementos não cobertos). */
  RM: number;
  /** Elementos que o item cobre por completo. */
  cobertura?: string[];
}

export const TETO_REDUCAO = 0.75;

/** K = 10 × (1 + andar). */
export const kArmadura = (andar: number): number => 10 * (1 + andar);

export function reducao(R: number, andar: number): number {
  if (R <= 0) return 0;
  return Math.min(TETO_REDUCAO, R / (R + kArmadura(andar)));
}

export function defesaContra(d: Defesas, tipo: TipoDano): number {
  if (tipo === "impacto") return d.RF;
  if (tipo === "cortante" || tipo === "perfurante") return d.RP;
  if (tipo === "verdadeiro") return 0;
  const elemento = tipo.slice("magico:".length);
  return d.cobertura?.includes(elemento) ? d.RM : d.RM * 0.5;
}

export interface EntradaDano {
  bruto: number;
  tipo: TipoDano;
  defesas: Defesas;
  andar: number;
  /** Fração da R ignorada (0 a 1). */
  penetracao?: number;
  critico?: boolean;
}

/** Crítico ×1,5 antes da armadura; arredonda para baixo; mínimo 1 num acerto. */
export function danoFinal(e: EntradaDano): number {
  if (e.bruto <= 0) return 0;
  const bruto = e.bruto * (e.critico ? 1.5 : 1);
  const R = defesaContra(e.defesas, e.tipo) * (1 - clamp(e.penetracao ?? 0, 0, 1));
  return Math.max(1, Math.floor(bruto * (1 - reducao(R, e.andar))));
}

export interface ParteDano {
  bruto: number;
  tipo: TipoDano;
}

/** Dano dividido em tipos (ex.: golpe marcial com composição: 50% físico, 50% elemental). */
export function danoDividido(partes: ParteDano[], defesas: Defesas, andar: number, extra: { penetracao?: number; critico?: boolean } = {}): number {
  const soma = partes.reduce((s, p) => s + danoFinal({ ...p, defesas, andar, ...extra }), 0);
  return soma;
}

const OPOSTOS: Record<string, string> = { fogo: "agua", agua: "fogo", terra: "ar", ar: "terra", luz: "trevas", trevas: "luz" };

/** +25% contra alvo com núcleo oposto. */
export function multiplicadorElemental(elementoAtaque: string, elementoAlvo?: string): number {
  return elementoAlvo !== undefined && OPOSTOS[elementoAtaque] === elementoAlvo ? 1.25 : 1;
}

export type Cobertura = "nenhuma" | "parcial" | "tres_quartos" | "total";

/** Bônus de Esquiva; `null` significa que o alvo não pode ser escolhido diretamente. */
export function bonusCobertura(c: Cobertura): number | null {
  switch (c) {
    case "nenhuma": return 0;
    case "parcial": return 2;
    case "tres_quartos": return 5;
    case "total": return null;
  }
}

export type SituacaoAlcance = "normal" | "desvantagem" | "impossivel";

/** Entre o alcance normal e o dobro há desvantagem; além disso é impossível. */
export function situacaoAlcance(distanciaM: number, alcanceNormalM: number): SituacaoAlcance {
  if (distanciaM <= alcanceNormalM) return "normal";
  return distanciaM <= alcanceNormalM * 2 ? "desvantagem" : "impossivel";
}
