import type { Atributo, Rng } from "./tipos.js";
import { dado } from "./rng.js";
import type { Defesas } from "./combate.js";

// ---------- Dados de arma ----------
export const ESCADA_DADOS = ["1d4", "1d6", "1d8", "1d10", "1d12", "2d6"] as const;
export type Dado = (typeof ESCADA_DADOS)[number];

export function parseDado(d: string): { qtd: number; faces: number } {
  const m = /^(\d+)d(\d+)$/.exec(d);
  if (!m) throw new Error(`Dado inválido: ${d}`);
  return { qtd: Number(m[1]), faces: Number(m[2]) };
}
export function mediaDado(d: string): number {
  const { qtd, faces } = parseDado(d);
  return (qtd * (faces + 1)) / 2;
}
export function rolarDado(rng: Rng, d: string): number {
  const { qtd, faces } = parseDado(d);
  let soma = 0;
  for (let i = 0; i < qtd; i++) soma += dado(rng, faces);
  return soma;
}
export function subirDado(d: Dado, passos: number): Dado {
  const i = Math.min(ESCADA_DADOS.length - 1, ESCADA_DADOS.indexOf(d) + passos);
  return ESCADA_DADOS[i]!;
}

// ---------- Armas ----------
export type CategoriaArma =
  | "desarmado" | "leve" | "media" | "pesada" | "haste" | "arremesso"
  | "arco_curto" | "arco_longo" | "besta_pesada" | "foco_magico";

export interface DefinicaoArma {
  dado: Dado;
  maos: 1 | 2;
  alcanceM: number;
  /** Alcance longo (com desvantagem), quando houver. */
  alcanceLongoM?: number;
  req: Partial<Record<Atributo, number>>;
}

export const ARMAS_BASE: Record<CategoriaArma, DefinicaoArma> = {
  desarmado: { dado: "1d4", maos: 1, alcanceM: 1.5, req: {} },
  leve: { dado: "1d6", maos: 1, alcanceM: 1.5, req: { FOR: 8 } },
  media: { dado: "1d8", maos: 1, alcanceM: 1.5, req: { FOR: 10 } },
  pesada: { dado: "1d12", maos: 2, alcanceM: 1.5, req: { FOR: 14 } },
  haste: { dado: "1d8", maos: 2, alcanceM: 3, req: { FOR: 11 } },
  arremesso: { dado: "1d6", maos: 1, alcanceM: 9, alcanceLongoM: 18, req: { FOR: 8 } },
  arco_curto: { dado: "1d6", maos: 2, alcanceM: 24, alcanceLongoM: 48, req: { FOR: 8 } },
  arco_longo: { dado: "1d8", maos: 2, alcanceM: 45, alcanceLongoM: 90, req: { FOR: 12 } },
  besta_pesada: { dado: "1d12", maos: 2, alcanceM: 45, alcanceLongoM: 90, req: { FOR: 14 } },
  foco_magico: { dado: "1d6", maos: 1, alcanceM: 18, alcanceLongoM: 36, req: { INT: 10 } },
};

export type Qualidade = "comum" | "fina" | "rara" | "epica" | "lendaria";
export const PM_QUALIDADE: Record<Qualidade, number> = { comum: 0, fina: 1, rara: 2, epica: 3, lendaria: 4 };

export type Propriedade = "rapida" | "alcance" | "versatil" | "arremesso" | "defensiva" | "penetrante" | "brutal" | "elemental";
export const CUSTO_PROPRIEDADE: Record<Propriedade, number> = {
  rapida: 1, alcance: 1, versatil: 1, arremesso: 1, defensiva: 1, penetrante: 2, brutal: 2, elemental: 3,
};

export type Melhoria =
  | { tipo: "afiar" | "precisao" | "penetracao" | "equilibrio" }
  | { tipo: "propriedade"; propriedade: Propriedade };

export const LIMITES_MELHORIA = { afiar: 2, precisao: 3, penetracao: 3, equilibrio: 3, propriedades: 3 } as const;

export interface Arma {
  categoria: CategoriaArma;
  /** Andar de forja. */
  rank: number;
  qualidade: Qualidade;
  /** Nível da arma no rank atual (1 a 5). */
  nivel: number;
  melhorias: Melhoria[];
}

/** Marcas para sair do nível n da arma: 5 × n. */
export const marcasParaNivelArma = (n: number): number => 5 * n;

/** PM ganhos: qualidade + 4 por rank já conquistado + (nível − 1). */
export function pmGanhos(a: Arma): number {
  return PM_QUALIDADE[a.qualidade] + 4 * a.rank + (a.nivel - 1);
}

export function pmGastos(melhorias: Melhoria[]): number {
  return melhorias.reduce((s, m) => s + (m.tipo === "propriedade" ? CUSTO_PROPRIEDADE[m.propriedade] : 1), 0);
}

export interface ArmaCalculada {
  dado: Dado;
  mediaDado: number;
  plano: number;
  danoMedio: number;
  precisao: number;
  penetracao: number;
  propriedades: Propriedade[];
  exigencia: Partial<Record<Atributo, number>>;
  alcanceM: number;
  pmGanhos: number;
  pmGastos: number;
  erros: string[];
}

/** dano = dado atual + ⌊0,75 × média do dado × rank⌋. O dano não usa o mod. */
export function calcularArma(a: Arma): ArmaCalculada {
  const base = ARMAS_BASE[a.categoria];
  const contar = (t: string) => a.melhorias.filter((m) => m.tipo === t).length;
  const propriedades = a.melhorias.flatMap((m) => (m.tipo === "propriedade" ? [m.propriedade] : []));
  const erros: string[] = [];

  const afiar = contar("afiar");
  if (afiar > LIMITES_MELHORIA.afiar) erros.push("Afiar excede 2 passos.");
  if (contar("precisao") > LIMITES_MELHORIA.precisao) erros.push("Precisão excede +3.");
  if (contar("penetracao") > LIMITES_MELHORIA.penetracao) erros.push("Penetração excede 30%.");
  if (contar("equilibrio") > LIMITES_MELHORIA.equilibrio) erros.push("Equilíbrio excede −3.");
  if (propriedades.length > LIMITES_MELHORIA.propriedades) erros.push("Mais de 3 propriedades.");
  if (new Set(propriedades).size !== propriedades.length) erros.push("Propriedade repetida.");
  if (a.nivel < 1 || a.nivel > 5) erros.push("Nível da arma fora de 1 a 5.");
  const ganhos = pmGanhos(a);
  const gastos = pmGastos(a.melhorias);
  if (gastos > ganhos) erros.push(`PM insuficientes: ${gastos} gastos de ${ganhos}.`);

  const dadoAtual = subirDado(base.dado, Math.min(afiar, LIMITES_MELHORIA.afiar));
  const media = mediaDado(dadoAtual);
  const plano = Math.floor(0.75 * media * a.rank);
  const reducaoExigencia = Math.min(contar("equilibrio"), LIMITES_MELHORIA.equilibrio);
  const exigencia: Partial<Record<Atributo, number>> = {};
  for (const [k, v] of Object.entries(base.req)) exigencia[k as Atributo] = Math.max(0, (v as number) - (k === "FOR" ? reducaoExigencia : 0));

  return {
    dado: dadoAtual,
    mediaDado: media,
    plano,
    danoMedio: media + plano,
    precisao: Math.min(contar("precisao"), LIMITES_MELHORIA.precisao),
    penetracao: Math.min(contar("penetracao"), LIMITES_MELHORIA.penetracao) * 0.1 + (propriedades.includes("penetrante") ? 0.2 : 0),
    propriedades,
    exigencia,
    alcanceM: base.alcanceM + (propriedades.includes("alcance") ? 1.5 : 0),
    pmGanhos: ganhos,
    pmGastos: gastos,
    erros,
  };
}

/** Rola o dano bruto da arma (antes de crítico e armadura). Em duas mãos, Versátil sobe 1 passo. */
export function rolarDanoArma(rng: Rng, a: Arma, duasMaos = false): number {
  const c = calcularArma(a);
  const dadoUsado = duasMaos && c.propriedades.includes("versatil") ? subirDado(c.dado, 1) : c.dado;
  return rolarDado(rng, dadoUsado) + Math.floor(0.75 * mediaDado(dadoUsado) * a.rank);
}

// ---------- Armaduras ----------
export type CategoriaArmadura = "leve" | "media" | "pesada" | "magica";

export interface DefinicaoArmadura {
  RF: number;
  RP: number;
  RM: number;
  /** Limite do mod de AGI na Esquiva. */
  limiteModAGI: number;
  reqFOR?: number;
  reqINT?: number;
  pesoKg: number;
}

export const ARMADURAS_BASE: Record<CategoriaArmadura, DefinicaoArmadura> = {
  leve: { RF: 3, RP: 4, RM: 4, limiteModAGI: Infinity, reqFOR: 8, pesoKg: 5 },
  media: { RF: 6, RP: 8, RM: 3, limiteModAGI: 2, reqFOR: 11, pesoKg: 15 },
  pesada: { RF: 10, RP: 12, RM: 2, limiteModAGI: 0, reqFOR: 14, pesoKg: 30 },
  magica: { RF: 1, RP: 1, RM: 10, limiteModAGI: Infinity, reqINT: 11, pesoKg: 3 },
};
const ESCUDO_BASE = { RF: 3, RP: 3 };

/** R = R_base × (1 + rank). Com rank igual ao andar, o percentual de redução se mantém. */
export function defesasArmadura(categoria: CategoriaArmadura, rank: number, opcoes: { escudo?: boolean; cobertura?: string[] } = {}): Defesas {
  const b = ARMADURAS_BASE[categoria];
  const f = 1 + rank;
  return {
    RF: (b.RF + (opcoes.escudo ? ESCUDO_BASE.RF : 0)) * f,
    RP: (b.RP + (opcoes.escudo ? ESCUDO_BASE.RP : 0)) * f,
    RM: b.RM * f,
    cobertura: (opcoes.cobertura ?? []).slice(0, 2),
  };
}

// ---------- Armadura por peças (elmo, peitoral, braçadeira, calças, botas) ----------
export type PecaArmadura = "elmo" | "peitoral" | "braceira" | "calcas" | "botas";
export const PECAS_ARMADURA: readonly PecaArmadura[] = ["elmo", "peitoral", "braceira", "calcas", "botas"];

/** Fração do valor do conjunto completo que cada peça carrega (soma 100%). */
export const FRACAO_PECA: Record<PecaArmadura, number> = { elmo: 0.15, peitoral: 0.4, braceira: 0.1, calcas: 0.2, botas: 0.15 };

export interface PecaEquipada {
  peca: PecaArmadura;
  categoria: CategoriaArmadura;
  rank: number;
  cobertura?: string[];
}

/**
 * Defesas somando as peças equipadas (categorias podem ser misturadas). O limite do mod de AGI
 * na Esquiva vem do peitoral; sem peitoral, não há limite. O escudo soma +3 RF e +3 RP (rank 0).
 */
export function defesasConjunto(pecas: PecaEquipada[], escudo?: { rank?: number } | null): { defesas: Defesas; limiteModAGI: number } {
  let RF = 0;
  let RP = 0;
  let RM = 0;
  const cobertura = new Set<string>();
  for (const p of pecas) {
    const b = ARMADURAS_BASE[p.categoria];
    const f = FRACAO_PECA[p.peca] * (1 + p.rank);
    RF += b.RF * f;
    RP += b.RP * f;
    RM += b.RM * f;
    for (const el of p.cobertura ?? []) cobertura.add(el);
  }
  if (escudo) {
    const f = 1 + (escudo.rank ?? 0);
    RF += 3 * f;
    RP += 3 * f;
  }
  const peitoral = pecas.find((p) => p.peca === "peitoral");
  return {
    defesas: { RF, RP, RM, cobertura: [...cobertura].slice(0, 2) },
    limiteModAGI: peitoral ? ARMADURAS_BASE[peitoral.categoria].limiteModAGI : Infinity,
  };
}

// ---------- Slots de equipamento ----------
export type SlotEquipamento = PecaArmadura | "arma_principal" | "arma_adicional" | "escudo";
export const MAX_ARMAS_ADICIONAIS = 2;
