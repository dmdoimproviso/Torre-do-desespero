import { danoDividido, multiplicadorElemental } from "../regras/index.js";
import type { TipoDano } from "../regras/index.js";
import type { EstadoReal } from "../tipos.ts";
import { defesasEfetivas } from "./estado.ts";

export interface ParteBruta {
  bruto: number;
  tipo: TipoDano;
}

/**
 * Aplica dano a um alvo: oposição elemental (+25%), armadura por tipo de dano, absorção e vida.
 * Marca o alvo como derrotado quando a vida chega a 0.
 */
export function aplicarDano(
  er: EstadoReal, partes: ParteBruta[], o: { andar: number; penetracao?: number; critico?: boolean },
): { dano: number; absorvido: number; derrotado: boolean } {
  const ajustadas = partes.map((p) => {
    if (typeof p.tipo === "string" && p.tipo.startsWith("magico:")) {
      const el = p.tipo.slice(7);
      const mult = Math.max(1, ...er.nucleos.map((n) => multiplicadorElemental(el, n)));
      return { ...p, bruto: p.bruto * mult };
    }
    return p;
  });
  let restante = danoDividido(ajustadas, defesasEfetivas(er), o.andar, { penetracao: o.penetracao, critico: o.critico });
  let absorvido = 0;
  if (er.absorcao && er.absorcao.pontos > 0) {
    absorvido = Math.min(er.absorcao.pontos, restante);
    er.absorcao.pontos -= absorvido;
    restante -= absorvido;
  }
  er.vida = Math.max(0, er.vida - restante);
  let derrotado = false;
  if (er.vida <= 0) {
    er.morto = true;
    er.condicoes = [];
    derrotado = true;
  }
  return { dano: restante, absorvido, derrotado };
}
