import { ATRIBUTOS, type Atributo, type Atributos } from "./tipos.js";

/** Buff, debuff ou regra do mestre que altera atributos (valor bruto) por um tempo ou até ser removido. */
export interface ModificadorAtributo {
  id: string;
  nome: string;
  tipo: "buff" | "debuff" | "item" | "regra";
  efeitos: Array<{ atributo: Atributo; valor: number }>;
  /** Fim, em segundos do relógio da campanha; sem valor, dura até o mestre remover. */
  ate_s?: number | null;
  origem?: string;
}

export const modificadorAtivo = (m: ModificadorAtributo, agoraS?: number): boolean =>
  m.ate_s === undefined || m.ate_s === null || agoraS === undefined || m.ate_s > agoraS;

/** Atributos efetivos = base + modificadores ativos (mínimo 1). O mod de cada andar é calculado em cima deles. */
export function atributosEfetivos(base: Atributos, mods: ModificadorAtributo[], agoraS?: number): Atributos {
  const r = { ...base };
  for (const m of mods) {
    if (!modificadorAtivo(m, agoraS)) continue;
    for (const e of m.efeitos) if (ATRIBUTOS.includes(e.atributo)) r[e.atributo] = (r[e.atributo] ?? 0) + e.valor;
  }
  for (const a of ATRIBUTOS) r[a] = Math.max(1, r[a] ?? 1);
  return r;
}
