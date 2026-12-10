import { penalidadesPorMortes, tipoDeMorte } from "../regras/index.js";
import type { Causador } from "../regras/index.js";
import type { Db } from "../db.ts";
import type { Campanha, EstadoReal, Participante } from "../tipos.ts";

export interface MorteEmCombate {
  alvo: Participante;
  estadoAlvo: EstadoReal;
  /** Participante que causou a morte (pode faltar em dano contínuo de fonte desconhecida). */
  autor?: { part: Participante; er: EstadoReal };
}

export function causadorDe(autor?: MorteEmCombate["autor"]): Causador {
  if (!autor) return { tipo: "outro" };
  if (autor.part.tipo === "pj") return { tipo: "jogador" };
  return { tipo: autor.part.tipo === "npc" ? "npc" : "monstro", nomeado: autor.er.nomeado };
}

/**
 * Consequências de um personagem de jogador chegar a 0 de vida:
 * monstro comum, renascimento; NPC nomeado ou outro jogador, morte verdadeira.
 * Só jogadores com ficha passam por aqui; monstros apenas ficam derrotados.
 */
export async function processarMorte(db: Db, campanha: Campanha, m: MorteEmCombate) {
  if (m.alvo.tipo !== "pj" || !m.alvo.personagem_id) return { tipo: "derrotado" as const };
  const tipo = tipoDeMorte(causadorDe(m.autor));
  const personagemId = m.alvo.personagem_id;

  if (tipo === "renascimento") {
    const ganho = Number((campanha.configuracao as any)?.desespero_por_morte ?? 0);
    const mortes = await db.rpc<number>("aplicar_renascimento", {
      p_personagem: personagemId, p_desespero_ganho: ganho, p_vida: m.estadoAlvo.vidaMax, p_mana: m.estadoAlvo.manaMax,
    }, "servidor");
    const sugestao = penalidadesPorMortes(mortes);
    await db.inserir("eventos", {
      campanha_id: campanha.id, tipo: "penalidades_sugeridas", visibilidade: "mestre", visivel_para: [],
      dados: { personagem: personagemId, mortes, sugestao, aviso: "Atribua o Desespero pela narrativa e aprove as penalidades." },
    });
    return { tipo: "renascimento" as const, mortes, sugestao };
  }
  if (tipo === "verdadeira") {
    await db.rpc("aplicar_morte_verdadeira", { p_personagem: personagemId, p_condicoes: [] }, "servidor");
    await db.inserir("eventos", {
      campanha_id: campanha.id, tipo: "morte_verdadeira_aviso", visibilidade: "mestre", visivel_para: [],
      dados: { personagem: personagemId, aviso: "Defina as condições de renascimento." },
    });
    return { tipo: "verdadeira" as const };
  }
  await db.inserir("eventos", {
    campanha_id: campanha.id, tipo: "morte_a_criterio", visibilidade: "mestre", visivel_para: [],
    dados: { personagem: personagemId, aviso: "Morte sem causador identificado: decida o desfecho." },
  });
  return { tipo: "criterio_do_mestre" as const };
}
