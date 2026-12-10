import { mod, regenerarFora, statusDerivados } from "../regras/index.js";
import type { QualidadeDescanso } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Campanha, Chamador, Combate, Item, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem, relogioAgora } from "./estado.ts";

export interface EntradaDescanso {
  campanhaId: string;
  horas: number;
  qualidade: QualidadeDescanso;
  /** Sem lista, todos os personagens de jogador vivos. */
  personagemIds?: string[];
  semSuprimentos?: string[];
  /** Padrão: avança o relógio da campanha junto. */
  avancarRelogio?: boolean;
}

/** Descanso fora de combate (só o mestre): regenera vida e mana e, se quiser, avança o relógio. */
export async function descansar(db: Db, ch: Chamador, e: EntradaDescanso) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre conduz o descanso.");
  if (!(e.horas > 0 && e.horas <= 24)) throw new ErroRegra(422, "Informe de 0 a 24 horas.");
  const campanha = await db.obter<Campanha>("campanhas", e.campanhaId);
  if (!campanha) throw new ErroRegra(404, "Campanha não encontrada.");
  const ativos = await db.listar<Combate>("combates", { campanha_id: campanha.id, estado: "ativo" });
  if (ativos.length > 0) throw new ErroRegra(409, "Há um combate ativo: encerre-o antes de descansar.");

  const todos = await db.listar<Personagem>("personagens", { campanha_id: campanha.id, tipo: "pj", estado: "vivo" });
  const alvos = todos.filter((p) => !e.personagemIds || e.personagemIds.includes(p.id));
  const resultado = [];
  const agoraS = await relogioAgora(db, campanha.id);
  for (const p of alvos) {
    const andar = p.andar_atual ?? campanha.andar_atual;
    const atrs = atributosDoPersonagem(p, await db.listar<Item>("itens", { personagem_id: p.id }), agoraS);
    const s = statusDerivados({ atributos: atrs, pesoKg: p.peso_kg ?? 70, andar });
    const novo = regenerarFora(
      { vida: p.vida_atual, mana: p.mana_atual, restoVida: Number(p.resto_vida), restoMana: Number(p.resto_mana) },
      {
        vidaMax: s.vidaMax, manaMax: s.manaMax, modRES: mod(atrs.RES, andar), modVON: mod(atrs.VON, andar),
        horas: e.horas, qualidade: e.qualidade, semSuprimentos: e.semSuprimentos?.includes(p.id),
      },
    );
    await db.atualizar("personagens", p.id, { vida_atual: novo.vida, mana_atual: novo.mana, resto_vida: novo.restoVida, resto_mana: novo.restoMana });
    resultado.push({ id: p.id, nome: p.nome, vida: novo.vida, vidaMax: s.vidaMax, mana: novo.mana, manaMax: s.manaMax });
  }
  if (e.avancarRelogio !== false) {
    await db.rpc("avancar_relogio", { p_campanha: campanha.id, p_segundos: Math.round(e.horas * 3600), p_motivo: `descanso:${e.qualidade}` }, "usuario");
  }
  return { personagens: resultado };
}
