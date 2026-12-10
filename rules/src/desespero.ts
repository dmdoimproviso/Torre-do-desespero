import { ATRIBUTOS, type Atributo, type Atributos } from "./tipos.js";

export interface LimiarInstabilidade {
  /** Desespero mínimo (0 a 100) em que a faixa começa. */
  desde: number;
  faixa: string;
  efeito: string;
}

export const INSTABILIDADE_PADRAO: LimiarInstabilidade[] = [
  { desde: 0, faixa: "estavel", efeito: "nenhum" },
  { desde: 25, faixa: "inquieto", efeito: "nao_usa_reacao" },
  { desde: 50, faixa: "volatil", efeito: "ataca_alvo_mais_proximo_1x_por_combate" },
  { desde: 75, faixa: "colapso", efeito: "explode_ao_zerar_25pct_vida_maxima" },
];

export function faixaInstabilidade(desespero: number, tabela: LimiarInstabilidade[] = INSTABILIDADE_PADRAO): LimiarInstabilidade {
  const d = Math.min(100, Math.max(0, desespero));
  return [...tabela].sort((a, b) => a.desde - b.desde).filter((l) => d >= l.desde).pop() ?? tabela[0]!;
}

export interface MonstroBase {
  vidaMax: number;
  manaMax: number;
  atributos: Atributos;
  /** Até 3 atributos que o Desespero reforça. */
  atributosDesespero: Atributo[];
}

/** Desespero D (0 a 100): vida e mana × (1 + 0,5 × D/100); atributos listados + ⌊10 × D/100⌋. */
export function escalarMonstro(m: MonstroBase, desespero: number) {
  const D = Math.min(100, Math.max(0, desespero)) / 100;
  const bonusAtributo = Math.floor(10 * D);
  const atributos = { ...m.atributos };
  for (const a of m.atributosDesespero.slice(0, 3)) atributos[a] += bonusAtributo;
  return {
    vidaMax: Math.floor(m.vidaMax * (1 + 0.5 * D)),
    manaMax: Math.floor(m.manaMax * (1 + 0.5 * D)),
    atributos,
    bonusAtributo,
    multiplicadorPoder: 1 + 0.5 * D,
  };
}

export const poderDeEncontro = (poder: number, desespero: number): number => poder * (1 + 0.5 * (Math.min(100, Math.max(0, desespero)) / 100));

// ---------- Morte e renascimento ----------
export interface Causador {
  tipo: "monstro" | "npc" | "jogador" | "outro";
  nomeado?: boolean;
}

/** NPC nomeado ou outro jogador causam morte verdadeira; monstros comuns, renascimento. */
export function tipoDeMorte(c: Causador): "renascimento" | "verdadeira" | "criterio_do_mestre" {
  if (c.tipo === "jogador") return "verdadeira";
  if (c.tipo === "npc" || c.tipo === "monstro") return c.nomeado ? "verdadeira" : "renascimento";
  return "criterio_do_mestre";
}

export interface PenalidadesRenascimento {
  desespero: true;
  traco: "leve" | "normal";
  /** Fração máxima dos recursos carregados perdida. */
  perdaRecursosMax: number;
  perdaEquipamento: boolean;
  bloqueioHabilidade: boolean;
}

/** Tabela padrão por número de mortes (o mestre pode sobrescrever). */
export function penalidadesPorMortes(mortes: number): PenalidadesRenascimento {
  return {
    desespero: true,
    traco: mortes <= 1 ? "leve" : "normal",
    perdaRecursosMax: mortes >= 2 ? 0.25 : 0,
    perdaEquipamento: mortes >= 4,
    bloqueioHabilidade: mortes >= 6,
  };
}

/** Vida e mana voltam ao máximo; condições são removidas e recargas zeradas. */
export function estadoAoRenascer(vidaMax: number, manaMax: number) {
  return { vida: vidaMax, mana: manaMax, condicoes: [] as string[], recargas: {} as Record<string, number> };
}

// ---------- Condições e resistência ----------
export const CONDICOES: Record<string, "RES" | "VON"> = {
  queimado: "RES", envenenado: "RES", sangrando: "RES", lento: "RES", enraizado: "RES",
  atordoado: "RES", paralisado: "RES", cego: "RES", enfraquecido: "RES",
  amedrontado: "VON", silenciado: "VON", provocado: "VON", sonolento: "VON", comandado: "VON",
};

export const atributosDeResistencia = (): Atributo[] => ATRIBUTOS.filter((a) => a === "RES" || a === "VON");
