import { adicionarMarcas, indiceDoDia, marcasEstudo, marcasUsoPorCena, mod, NIVEL_MAX_HABILIDADE } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Campanha, Chamador, Combate, Item, Participante, Personagem, PersonagemHabilidade, Relogio, Segredo } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem, relogioAgora } from "./estado.ts";
import { criarRascunhoDeMelhoria } from "./melhorias.ts";

export interface SubidaDeNivel {
  habilidadeId: string;
  personagemId: string;
  de: number;
  para: number;
}

async function gravar(db: Db, ph: PersonagemHabilidade, ganho: number, origem: "uso" | "estudo"): Promise<SubidaDeNivel | null> {
  const novo = adicionarMarcas({ nivel: ph.nivel, marcas: ph.marcas, marcasEstudoNivel: ph.marcas_estudo_nivel }, ganho, origem);
  await db.atualizar("personagem_habilidades", ph.id, { nivel: novo.nivel, marcas: novo.marcas, marcas_estudo_nivel: novo.marcasEstudoNivel });
  if (novo.nivel > ph.nivel) {
    await criarRascunhoDeMelhoria(db, { ...ph, nivel: novo.nivel });
    return { habilidadeId: ph.id, personagemId: ph.personagem_id, de: ph.nivel, para: novo.nivel };
  }
  return null;
}

/**
 * Ao encerrar o combate, cada habilidade usada rende marcas (1 por uso, no máximo 3 por cena).
 * Quem sobe de nível ganha um rascunho de melhoria para o mestre.
 */
export async function aplicarMarcasDeCombate(db: Db, combateId: string): Promise<SubidaDeNivel[]> {
  const partes = await db.listar<Participante>("combate_participantes", { combate_id: combateId });
  const subidas: SubidaDeNivel[] = [];
  for (const p of partes) {
    if (!p.personagem_id) continue;
    const seg = await db.obter<Segredo>("combate_segredos", p.id, "participante_id");
    for (const [habId, usos] of Object.entries(seg?.estado_real.marcasCena ?? {})) {
      const ph = await db.obter<PersonagemHabilidade>("personagem_habilidades", habId);
      if (!ph || ph.personagem_id !== p.personagem_id || ph.nivel >= NIVEL_MAX_HABILIDADE) continue;
      const s = await gravar(db, ph, marcasUsoPorCena(usos), "uso");
      if (s) subidas.push(s);
    }
  }
  return subidas;
}

export interface EntradaEstudo {
  habilidadeId: string;
  /** Padrão: avança 1 hora no relógio da campanha. */
  avancarRelogio?: boolean;
}

/**
 * Estudo (mestre, fora de combate): 1 sessão por habilidade por dia, com mentor, tomo ou treino.
 * Rende 3 + ⌊mod INT / 2⌋ marcas, no máximo 50% das marcas de cada nível.
 */
export async function estudar(db: Db, ch: Chamador, e: EntradaEstudo) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "O estudo acontece no tempo livre conduzido pelo mestre.");
  const ph = await db.obter<PersonagemHabilidade>("personagem_habilidades", e.habilidadeId);
  if (!ph) throw new ErroRegra(404, "Habilidade do personagem não encontrada.");
  const pj = await db.obter<Personagem>("personagens", ph.personagem_id);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const campanha = await db.obter<Campanha>("campanhas", pj.campanha_id);
  if (!campanha) throw new ErroRegra(404, "Campanha não encontrada.");
  if (ph.nivel >= NIVEL_MAX_HABILIDADE) throw new ErroRegra(409, "A habilidade já está no nível máximo.");
  if ((await db.listar<Combate>("combates", { campanha_id: campanha.id, estado: "ativo" })).length > 0) throw new ErroRegra(409, "Há um combate ativo.");

  const [relogio] = await db.listar<Relogio>("relogios", { campanha_id: campanha.id });
  const dia = relogio ? indiceDoDia(Number(relogio.relogio_s), relogio.amanhecer_h) : 0;
  const chave = `estudo:${ph.id}`;
  const [flag] = await db.listar<{ valor: number }>("campanha_flags", { campanha_id: campanha.id, chave });
  if (flag && Number(flag.valor) === dia) throw new ErroRegra(409, "Esta habilidade já foi estudada hoje.");

  const atrs = atributosDoPersonagem(pj, await db.listar<Item>("itens", { personagem_id: pj.id }), await relogioAgora(db, campanha.id));
  const ganho = marcasEstudo(mod(atrs.INT, pj.andar_atual ?? campanha.andar_atual));
  const antes = { nivel: ph.nivel, marcas: ph.marcas, marcasEstudoNivel: ph.marcas_estudo_nivel };
  const subida = await gravar(db, ph, ganho, "estudo");
  await db.upsert("campanha_flags", { campanha_id: campanha.id, chave, valor: dia }, ["campanha_id", "chave"]);
  if (e.avancarRelogio !== false) {
    await db.rpc("avancar_relogio", { p_campanha: campanha.id, p_segundos: 3600, p_motivo: "estudo" }, "usuario");
  }
  const depois = await db.obter<PersonagemHabilidade>("personagem_habilidades", ph.id);
  return {
    marcasOferecidas: ganho, antes, nivel: depois!.nivel, marcas: depois!.marcas, marcasEstudoNoNivel: depois!.marcas_estudo_nivel,
    subiu: subida ? { de: subida.de, para: subida.para } : null,
  };
}
