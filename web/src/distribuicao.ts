import { ATRIBUTOS } from "./regras/index.js";
import type { Atributo } from "./regras/index.js";

/** atributo → posição do valor na lista rolada (a mesma forma que o servidor espera). */
export type Atribuicao = Partial<Record<Atributo, number>>;

export interface Estado {
  valores: number[];
  atribuicao: Atribuicao;
  /** Posição do valor escolhido na bandeja, à espera de um atributo. */
  selecionado: number | null;
}

export function iniciar(valores: number[], rascunho: Atribuicao = {}): Estado {
  const atribuicao: Atribuicao = {};
  const usados = new Set<number>();
  for (const a of ATRIBUTOS) {
    const i = rascunho[a];
    if (i !== undefined && Number.isInteger(i) && i >= 0 && i < valores.length && !usados.has(i)) {
      atribuicao[a] = i;
      usados.add(i);
    }
  }
  return { valores, atribuicao, selecionado: null };
}

/** Valores ainda na bandeja: cada valor usado sai da lista. */
export function restantes(e: Estado): Array<{ indice: number; valor: number }> {
  const usados = new Set(Object.values(e.atribuicao));
  return e.valores.map((valor, indice) => ({ indice, valor })).filter((v) => !usados.has(v.indice));
}

export const valorDe = (e: Estado, a: Atributo): number | undefined => {
  const i = e.atribuicao[a];
  return i === undefined ? undefined : e.valores[i];
};

/** Escolhe (ou desescolhe) um valor da bandeja. */
export function selecionar(e: Estado, indice: number): Estado {
  if (!restantes(e).some((v) => v.indice === indice)) return e;
  return { ...e, selecionado: e.selecionado === indice ? null : indice };
}

/**
 * Toque num atributo: com um valor escolhido, coloca-o ali (o valor que já estava volta para a bandeja);
 * sem valor escolhido, devolve à bandeja o valor que o atributo tinha.
 */
export function tocarAtributo(e: Estado, a: Atributo): Estado {
  const atribuicao = { ...e.atribuicao };
  if (e.selecionado !== null) {
    atribuicao[a] = e.selecionado;
    return { ...e, atribuicao, selecionado: null };
  }
  if (atribuicao[a] === undefined) return e;
  delete atribuicao[a];
  return { ...e, atribuicao };
}

export const completo = (e: Estado): boolean => ATRIBUTOS.every((a) => e.atribuicao[a] !== undefined);
