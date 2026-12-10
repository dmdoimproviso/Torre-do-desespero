import { ATRIBUTOS, modificadores as modsDeAtributos } from "../regras/index.js";
import type { Atributo } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Campanha, Chamador, Combate, Item, Participante, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem, relogioAgora } from "./estado.ts";

export interface EntradaAndar {
  campanhaId: string;
  andar: number;
  /** Sem lista, move todos os personagens de jogador vivos e muda o andar da campanha. */
  personagemIds?: string[];
}

/**
 * O mestre muda o número do andar do jogador; as regras do andar passam a valer nos modificadores:
 * mod = ⌊(atributo − 10 − 10 × andar) ÷ 2⌋. Os atributos em si não mudam.
 */
export async function mudarAndar(db: Db, ch: Chamador, e: EntradaAndar) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre muda o andar.");
  if (!Number.isInteger(e.andar) || e.andar < 0 || e.andar > 99) throw new ErroRegra(422, "Informe um andar de 0 a 99.");
  const campanha = await db.obter<Campanha>("campanhas", e.campanhaId);
  if (!campanha) throw new ErroRegra(404, "Campanha não encontrada.");
  const todos = (await db.listar<Personagem>("personagens", { campanha_id: campanha.id, tipo: "pj", estado: "vivo" })).filter((p) => p.controle === "jogador");
  const alvos = e.personagemIds ? todos.filter((p) => e.personagemIds!.includes(p.id)) : todos;
  if (e.personagemIds && alvos.length !== e.personagemIds.length) throw new ErroRegra(404, "Algum personagem não foi encontrado.");

  const ocupados = new Set<string>();
  for (const c of await db.listar<Combate>("combates", { campanha_id: campanha.id, estado: "ativo" })) {
    for (const p of await db.listar<Participante>("combate_participantes", { combate_id: c.id })) if (p.personagem_id) ocupados.add(p.personagem_id);
  }
  const emCombate = alvos.filter((p) => ocupados.has(p.id));
  if (emCombate.length > 0) throw new ErroRegra(409, `Em combate: ${emCombate.map((p) => p.nome).join(", ")}. Encerre o combate antes de mudar o andar.`);

  const resultado = [];
  const agoraS = await relogioAgora(db, campanha.id);
  for (const p of alvos) {
    const itens = await db.listar<Item>("itens", { personagem_id: p.id });
    const atrs = atributosDoPersonagem(p, itens, agoraS);
    const antes = modsDeAtributos(atrs, p.andar_atual ?? 0);
    const depois = modsDeAtributos(atrs, e.andar);
    await db.atualizar("personagens", p.id, { andar_atual: e.andar });
    const mods = Object.fromEntries(ATRIBUTOS.map((a: Atributo) => [a, [antes[a], depois[a]]]));
    if (p.dono_id) {
      await db.inserir("eventos", { campanha_id: campanha.id, tipo: "andar_alterado", visibilidade: "selecionados", visivel_para: [p.dono_id], dados: { personagem: p.id, de: p.andar_atual ?? 0, para: e.andar, mods } });
    }
    resultado.push({ id: p.id, nome: p.nome, de: p.andar_atual ?? 0, para: e.andar, mods });
  }
  if (!e.personagemIds) await db.atualizar("campanhas", campanha.id, { andar_atual: e.andar });
  return { andar: e.andar, personagens: resultado, campanhaMudou: !e.personagemIds };
}
