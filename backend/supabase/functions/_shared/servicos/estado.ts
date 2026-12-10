import { atributosEfetivos, defesasConjunto, escalarMonstro, maestria, statusDerivados } from "../regras/index.js";
import type { Atributo, Atributos, Defesas, ModificadorAtributo, PecaEquipada } from "../regras/index.js";
import type { Db } from "../db.ts";
import type {
  CriaturaDados, EstadoReal, HabilidadeSnapshot, Item, Participante, Personagem, Relogio,
} from "../tipos.ts";

export const SEM_LIMITE_AGI = 99;

/** Segundos do relógio da campanha: modificadores com prazo só valem até lá. */
export async function relogioAgora(db: Db, campanhaId: string): Promise<number | undefined> {
  const [r] = await db.listar<Relogio>("relogios", { campanha_id: campanhaId });
  return r ? Number(r.relogio_s) : undefined;
}

const DEFESAS_ZERO = (): Defesas => ({ RF: 0, RP: 0, RM: 0, cobertura: [] });

/**
 * Equipamento a partir dos itens equipados.
 *  armadura: dados = { tipo: "armadura", peca: "elmo"|"peitoral"|"braceira"|"calcas"|"botas", categoria, rank, cobertura? }
 *  escudo:   dados = { tipo: "escudo", rank? }
 *  arma:     dados = { tipo: "arma", categoria_arma, rank, qualidade, nivel, melhorias, tipo_dano }  (slot arma_principal)
 *  Qualquer item equipado pode trazer dados.bonus_atributos = { FOR: 1, ... }.
 */
export function lerEquipamento(itens: Item[]) {
  const equipados = itens.filter((i) => i.local === "equipado");
  const pecas: PecaEquipada[] = equipados
    .filter((i) => i.dados.tipo === "armadura" && i.dados.peca)
    .map((i) => ({ peca: i.dados.peca, categoria: i.dados.categoria, rank: i.dados.rank ?? 0, cobertura: i.dados.cobertura ?? [] }));
  const escudo = equipados.find((i) => i.dados.tipo === "escudo");
  const conjunto = defesasConjunto(pecas, escudo ? { rank: escudo.dados.rank ?? 0 } : null);
  const limiteModAGI = Number.isFinite(conjunto.limiteModAGI) ? conjunto.limiteModAGI : SEM_LIMITE_AGI;
  const armas = equipados.filter((i) => i.dados.tipo === "arma");
  const arma = armas.find((i) => i.slot === "arma_principal") ?? armas.find((i) => !i.slot);
  const tipoDanoArma = (arma?.dados.tipo_dano ?? "impacto") as EstadoReal["tipoDanoArma"];
  const armaEquipada: EstadoReal["armaEquipada"] = arma?.dados.categoria_arma
    ? {
        arma: {
          categoria: arma.dados.categoria_arma, rank: arma.dados.rank ?? 0, qualidade: arma.dados.qualidade ?? "comum",
          nivel: arma.dados.nivel ?? 1, melhorias: arma.dados.melhorias ?? [],
        },
        tipoDano: tipoDanoArma,
      }
    : null;
  const bonusDeItens: ModificadorAtributo[] = equipados
    .filter((i) => i.dados.bonus_atributos)
    .map((i) => ({
      id: `item:${i.id}`, nome: i.nome, tipo: "item" as const,
      efeitos: Object.entries(i.dados.bonus_atributos as Record<string, number>).map(([atributo, valor]) => ({ atributo: atributo as Atributo, valor })),
    }));
  return { defesas: conjunto.defesas, limiteModAGI, tipoDanoArma, armaEquipada, bonusDeItens };
}

/** Atributos que valem nos testes: base + modificadores da ficha + bônus de itens equipados. */
export function atributosDoPersonagem(p: Personagem, itens: Item[], agoraS?: number): Atributos {
  return atributosEfetivos(p.atributos, [...(p.modificadores ?? []), ...lerEquipamento(itens).bonusDeItens], agoraS);
}

export function montarEstadoPersonagem(
  p: Personagem, habilidades: HabilidadeSnapshot[], itens: Item[], andar: number, agoraS?: number,
): EstadoReal {
  const atributos = atributosDoPersonagem(p, itens, agoraS);
  const s = statusDerivados({ atributos, pesoKg: p.peso_kg ?? 70, andar });
  const eq = lerEquipamento(itens);
  const nucleos = Array.isArray((p.fontes as any)?.nucleos) ? ((p.fontes as any).nucleos as string[]) : [];
  return {
    vida: Math.min(p.vida_atual, s.vidaMax),
    vidaMax: s.vidaMax,
    mana: Math.min(p.mana_atual, s.manaMax),
    manaMax: s.manaMax,
    atributos,
    maestria: maestria(p.nivel),
    defesas: eq.defesas,
    limiteModAGI: eq.limiteModAGI,
    bonusEsquiva: 0,
    tipoDanoArma: eq.tipoDanoArma,
    nucleos,
    nomeado: p.nomeado,
    desespero: p.desespero,
    condicoes: [],
    absorcao: null,
    preparando: null,
    morto: false,
    habilidades,
    nivel: p.nivel,
    armaEquipada: eq.armaEquipada,
    especializacoes: p.especializacoes ?? [],
    marcasCena: {},
    brutalUsado: [],
  };
}

export function montarEstadoCriatura(c: CriaturaDados, andar: number, desespero?: number): EstadoReal {
  const s = statusDerivados({
    atributos: c.atributos, pesoKg: c.peso_kg ?? 70, andar,
    bonusVida: c.vida_bonus, bonusMana: c.mana_bonus,
  });
  const d = desespero ?? c.desespero_base ?? 0;
  const esc = escalarMonstro(
    { vidaMax: s.vidaMax, manaMax: s.manaMax, atributos: c.atributos, atributosDesespero: c.atributos_desespero ?? [] },
    d,
  );
  return {
    vida: esc.vidaMax,
    vidaMax: esc.vidaMax,
    mana: esc.manaMax,
    manaMax: esc.manaMax,
    atributos: esc.atributos,
    maestria: c.maestria ?? 2,
    defesas: { ...DEFESAS_ZERO(), ...(c.defesas ?? {}) },
    limiteModAGI: c.limite_mod_agi ?? SEM_LIMITE_AGI,
    bonusEsquiva: 0,
    tipoDanoArma: c.tipo_dano_arma ?? "impacto",
    nucleos: c.nucleos ?? [],
    nomeado: c.nomeado ?? false,
    desespero: d,
    condicoes: [],
    absorcao: null,
    preparando: null,
    morto: false,
    habilidades: c.habilidades ?? [],
    nivel: c.nivel ?? 1,
    armaEquipada: c.arma
      ? {
          arma: { categoria: c.arma.categoria_arma, rank: c.arma.rank ?? 0, qualidade: c.arma.qualidade ?? "comum", nivel: c.arma.nivel ?? 1, melhorias: c.arma.melhorias ?? [] },
          tipoDano: c.arma.tipo_dano ?? "impacto",
        }
      : null,
    especializacoes: c.especializacoes ?? [],
    marcasCena: {},
    brutalUsado: [],
  };
}

/** O que os jogadores veem: jogadores com números; monstros e NPCs em faixas de vida. */
export function estadoPublico(tipo: Participante["tipo"], er: EstadoReal): Record<string, unknown> {
  const condicoes = er.condicoes.map((c) => c.id);
  if (tipo === "pj") {
    return { vida: er.vida, vidaMax: er.vidaMax, mana: er.mana, manaMax: er.manaMax, condicoes, absorcao: er.absorcao?.pontos ?? 0, morto: er.morto };
  }
  const frac = er.vidaMax > 0 ? er.vida / er.vidaMax : 0;
  const faixa = er.morto || er.vida <= 0 ? "derrotado" : frac > 0.75 ? "ileso" : frac > 0.4 ? "ferido" : frac > 0.15 ? "gravemente_ferido" : "quase_morto";
  return { faixa, condicoes, morto: er.morto };
}

/** Defesas considerando condições (corrosivo −25%, protegido +25%). */
export function defesasEfetivas(er: EstadoReal): Defesas {
  const f = (er.condicoes.some((c) => c.id === "corrosivo") ? 0.75 : 1) * (er.condicoes.some((c) => c.id === "protegido") ? 1.25 : 1);
  return { RF: er.defesas.RF * f, RP: er.defesas.RP * f, RM: er.defesas.RM * f, cobertura: er.defesas.cobertura };
}
