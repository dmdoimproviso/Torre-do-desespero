import { clamp } from "./core.js";

export type QualidadeDescanso = "viagem" | "parado" | "abrigo" | "sono";
export const MULT_DESCANSO: Record<QualidadeDescanso, number> = { viagem: 0.5, parado: 1, abrigo: 1.5, sono: 1.5 };
export const TAXA_HORA = { vida: 0.04, mana: 0.15 } as const;
export const TETO_BONUS_REGEN = 0.5;

/** Mana por turno em combate: max(1, ⌊4% do máximo⌋ + ⌊mod VON / 2⌋), teto de 15% do máximo. */
export function manaPorTurno(manaMax: number, modVON: number): number {
  const bruto = Math.floor(0.04 * manaMax) + Math.floor(Math.max(0, modVON) / 2);
  const teto = Math.max(1, Math.floor(0.15 * manaMax));
  return Math.min(teto, Math.max(1, bruto));
}

/** Meditar (ação): 15% do máximo + mod VON. */
export function meditar(manaMax: number, modVON: number): number {
  return Math.max(0, Math.floor(0.15 * manaMax + modVON));
}

export const fatorPessoal = (modAtributo: number): number => clamp(1 + 0.05 * modAtributo, 0.5, 1.5);

export interface EstadoRegen {
  vida: number;
  mana: number;
  restoVida: number;
  restoMana: number;
}

export interface EntradaRegen {
  vidaMax: number;
  manaMax: number;
  modRES: number;
  modVON: number;
  horas: number;
  qualidade: QualidadeDescanso;
  /** Bônus de itens, habilidades e núcleos (limitado a +50%). */
  bonusVida?: number;
  bonusMana?: number;
  semSuprimentos?: boolean;
}

export const estaFerido = (vida: number, vidaMax: number): boolean => vida < 0.25 * vidaMax;

/** Regeneração fora de combate, hora a hora (o estado Ferido pode mudar durante o descanso). */
export function regenerarFora(inicial: EstadoRegen, e: EntradaRegen): EstadoRegen {
  let { vida, mana, restoVida, restoMana } = inicial;
  let restante = e.horas;
  const mult = MULT_DESCANSO[e.qualidade];
  const bVida = 1 + Math.min(e.bonusVida ?? 0, TETO_BONUS_REGEN);
  const bMana = 1 + Math.min(e.bonusMana ?? 0, TETO_BONUS_REGEN);
  while (restante > 0) {
    const passo = Math.min(1, restante);
    restante -= passo;
    const ferido = estaFerido(vida, e.vidaMax);
    const taxaVida = e.semSuprimentos ? 0 : e.vidaMax * TAXA_HORA.vida * mult * fatorPessoal(e.modRES) * bVida * (ferido ? 0.5 : 1);
    const taxaMana = e.manaMax * TAXA_HORA.mana * mult * fatorPessoal(e.modVON) * bMana;
    const totalVida = vida + restoVida + taxaVida * passo;
    vida = Math.min(e.vidaMax, Math.floor(totalVida));
    restoVida = vida >= e.vidaMax ? 0 : totalVida - vida;
    const totalMana = mana + restoMana + taxaMana * passo;
    mana = Math.min(e.manaMax, Math.floor(totalMana));
    restoMana = mana >= e.manaMax ? 0 : totalMana - mana;
  }
  return { vida, mana, restoVida, restoMana };
}

/** Tratamento de Ferido (teste de Medicina bem-sucedido): cura 10% da vida máxima. */
export function tratarFerido(vida: number, vidaMax: number): number {
  return Math.min(vidaMax, vida + Math.floor(0.1 * vidaMax));
}
