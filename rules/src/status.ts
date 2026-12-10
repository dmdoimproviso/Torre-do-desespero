import { ATRIBUTOS, type Atributo, type Atributos, type Rng } from "./tipos.js";
import { clamp, mod } from "./core.js";
import { dado } from "./rng.js";

export type PorteCriatura = "pequeno" | "medio" | "grande";
const FATOR_PORTE_DESLOCAMENTO: Record<PorteCriatura, number> = { pequeno: 0.9, medio: 1, grande: 1.2 };

export function modificadores(a: Atributos, andar: number): Record<Atributo, number> {
  const r = {} as Record<Atributo, number>;
  for (const k of ATRIBUTOS) r[k] = mod(a[k], andar);
  return r;
}

/** Fator de porte pelo peso: clamp(sqrt(peso/70), 0,9, 1,3). */
export function fatorPorte(pesoKg: number): number {
  return clamp(Math.sqrt(pesoKg / 70), 0.9, 1.3);
}

/** Vida usa os atributos brutos, não o mod. */
export function vidaMaxima(a: Atributos, pesoKg: number, bonus = 0): number {
  return 10 + Math.floor(((2 * a.RES + a.VON) / 3) * 3 * fatorPorte(pesoKg)) + bonus;
}

export function manaMaxima(a: Atributos, bonusNucleo = 0): number {
  return Math.floor(1.5 * a.INT + 0.5 * a.VON) + bonusNucleo;
}

/** Esquiva (CA): 10 + mod AGI (limitado pela armadura) + bônus de itens. */
export function esquiva(modAGI: number, limiteModArmadura = Infinity, bonusItens = 0): number {
  return 10 + Math.min(modAGI, limiteModArmadura) + bonusItens;
}

export const cargaMaximaKg = (forca: number): number => forca * 6;
export const sobrecarregado = (carregadoKg: number, forca: number): boolean => carregadoKg > (cargaMaximaKg(forca) * 2) / 3;

/** 9 m + 1,5 m × mod AGI, ajustado pelo porte, entre 3 m e 30 m. */
export function deslocamento(modAGI: number, porte: PorteCriatura = "medio"): number {
  return Math.round(clamp((9 + 1.5 * modAGI) * FATOR_PORTE_DESLOCAMENTO[porte], 3, 30) * 100) / 100;
}

export function iniciativa(rng: Rng, modAGI: number): number {
  return dado(rng, 20) + modAGI;
}

export interface Participante {
  id: string;
  ini: number;
  per: number;
}

/** Ordem por iniciativa; desempate por PER e depois por rolagem nova. */
export function ordenarIniciativa(participantes: Participante[], rng: Rng): Participante[] {
  const sorteio = new Map(participantes.map((p) => [p.id, rng()]));
  return [...participantes].sort(
    (a, b) => b.ini - a.ini || b.per - a.per || (sorteio.get(b.id) ?? 0) - (sorteio.get(a.id) ?? 0),
  );
}

export interface EntradaStatus {
  atributos: Atributos;
  pesoKg: number;
  andar: number;
  porte?: PorteCriatura;
  bonusVida?: number;
  bonusMana?: number;
  limiteModArmadura?: number;
  bonusEsquiva?: number;
}

export function statusDerivados(e: EntradaStatus) {
  const mods = modificadores(e.atributos, e.andar);
  return {
    mods,
    vidaMax: vidaMaxima(e.atributos, e.pesoKg, e.bonusVida ?? 0),
    manaMax: manaMaxima(e.atributos, e.bonusMana ?? 0),
    esquiva: esquiva(mods.AGI, e.limiteModArmadura, e.bonusEsquiva ?? 0),
    cargaMaxKg: cargaMaximaKg(e.atributos.FOR),
    deslocamentoM: deslocamento(mods.AGI, e.porte),
  };
}

export interface ItemDePeso {
  peso_kg: number;
  quantidade: number;
  local: string;
}

/** Peso que o personagem leva consigo: equipado e carregado (mochila), mais as moedas. Guardado não conta. */
export function pesoCarregado(itens: ItemDePeso[], moedas = 0): number {
  const itensKg = itens.filter((i) => i.local === "carregado" || i.local === "equipado").reduce((s, i) => s + Number(i.peso_kg) * i.quantidade, 0);
  return Math.round((itensKg + moedas / 100) * 100) / 100;
}

/** Carga máxima = FOR × 6 kg; acima de 2/3 do máximo, sobrecarregado; acima do máximo, não cabe. */
export function situacaoDeCarga(pesoKg: number, forca: number) {
  const max = cargaMaximaKg(forca);
  return { pesoKg, maxKg: max, sobrecarregado: pesoKg > (max * 2) / 3, excede: pesoKg > max };
}
