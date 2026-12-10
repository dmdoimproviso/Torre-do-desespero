import type { Atributo, Atributos } from "./tipos.js";

/** Requisitos de classe: informativos. Quem decide é o mestre, que pode ofertar mesmo sem cumprir. */
export type Requisito =
  | { tipo: "flag"; chave: string }
  | { tipo: "atributo"; atributo: Atributo; min: number }
  | { tipo: "mortes"; min: number }
  | { tipo: "nivel"; min: number }
  | { tipo: "classe" | "raca" | "nucleo"; chave: string }
  | { tipo: "especializacao"; id: string; grauMin?: number };

export interface FichaParaRequisitos {
  flags: string[];
  atributos: Atributos;
  mortes: number;
  nivel: number;
  fontes: { classe?: string; raca?: string; nucleos?: string[] };
  especializacoes: Array<{ id: string; grau: number }>;
}

export interface ResultadoRequisitos {
  ok: boolean;
  faltando: Array<{ requisito: Requisito; motivo: string }>;
}

export function avaliarRequisitos(f: FichaParaRequisitos, requisitos: Requisito[]): ResultadoRequisitos {
  const faltando: ResultadoRequisitos["faltando"] = [];
  for (const r of requisitos) {
    let ok = true;
    let motivo = "";
    switch (r.tipo) {
      case "flag": ok = f.flags.includes(r.chave); motivo = `Falta o fato "${r.chave}".`; break;
      case "atributo": ok = (f.atributos[r.atributo] ?? 0) >= r.min; motivo = `${r.atributo} precisa de ${r.min} ou mais (tem ${f.atributos[r.atributo] ?? 0}).`; break;
      case "mortes": ok = f.mortes >= r.min; motivo = `Precisa de ${r.min} morte(s) ou mais (tem ${f.mortes}).`; break;
      case "nivel": ok = f.nivel >= r.min; motivo = `Precisa de nível ${r.min} ou mais (tem ${f.nivel}).`; break;
      case "classe": ok = f.fontes.classe === r.chave; motivo = `Precisa ser da classe ${r.chave}.`; break;
      case "raca": ok = f.fontes.raca === r.chave; motivo = `Precisa ser da raça ${r.chave}.`; break;
      case "nucleo": ok = (f.fontes.nucleos ?? []).includes(r.chave); motivo = `Precisa do núcleo ${r.chave}.`; break;
      case "especializacao": {
        const e = f.especializacoes.find((x) => x.id === r.id);
        ok = !!e && e.grau >= (r.grauMin ?? 2);
        motivo = `Precisa da especialização ${r.id} em +${r.grauMin ?? 2} ou mais.`;
        break;
      }
    }
    if (!ok) faltando.push({ requisito: r, motivo });
  }
  return { ok: faltando.length === 0, faltando };
}
