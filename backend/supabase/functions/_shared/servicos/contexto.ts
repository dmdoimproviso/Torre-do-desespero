import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Campanha, Chamador, Combate, EstadoReal, Participante, Personagem, Segredo } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";

const clonar = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export interface ContextoAcao {
  combate: Combate;
  campanha: Campanha;
  todos: Participante[];
  ator: Participante;
  /** Cópia editável do estado de quem age. */
  erAtor: EstadoReal;
  mestre: boolean;
  meuTurno: boolean;
}

/** Carrega o combate e confere quem pode agir (papel, dono da ficha, combate ativo, ator vivo). */
export async function carregarContextoDeAcao(db: Db, ch: Chamador, combateId: string, participanteId: string): Promise<ContextoAcao> {
  if (ch.papel === "observador") throw new ErroRegra(403, "Observadores não agem em combate.");
  const mestre = ehMestre(ch.papel);
  const combate = await db.obter<Combate>("combates", combateId);
  if (!combate) throw new ErroRegra(404, "Combate não encontrado.");
  if (combate.estado !== "ativo") throw new ErroRegra(409, "O combate não está ativo.");
  const campanha = await db.obter<Campanha>("campanhas", combate.campanha_id);
  if (!campanha) throw new ErroRegra(404, "Campanha não encontrada.");
  const todos = (await db.listar<Participante>("combate_participantes", { combate_id: combate.id })).sort((a, b) => a.ordem - b.ordem);
  const ator = todos.find((p) => p.id === participanteId);
  if (!ator) throw new ErroRegra(404, "Participante não encontrado neste combate.");
  if (!mestre) {
    const pj = ator.personagem_id ? await db.obter<Personagem>("personagens", ator.personagem_id) : null;
    if (!pj || pj.dono_id !== ch.usuarioId || pj.controle !== "jogador") throw new ErroRegra(403, "Este participante não é seu.");
  }
  const seg = await db.obter<Segredo>("combate_segredos", ator.id, "participante_id");
  if (!seg) throw new ErroRegra(404, "Estado do participante não encontrado.");
  const erAtor = clonar(seg.estado_real);
  if (erAtor.morto || erAtor.vida <= 0) throw new ErroRegra(409, "Participante derrotado.");
  return { combate, campanha, todos, ator, erAtor, mestre, meuTurno: todos[combate.turno_atual]?.id === ator.id };
}

export interface AlvoCarregado {
  part: Participante;
  er: EstadoReal;
  antes: EstadoReal;
}

export async function carregarAlvo(db: Db, ctx: ContextoAcao, id: string): Promise<AlvoCarregado> {
  const part = id === ctx.ator.id ? ctx.ator : ctx.todos.find((p) => p.id === id);
  if (!part) throw new ErroRegra(404, "Alvo não encontrado neste combate.");
  let er: EstadoReal;
  if (id === ctx.ator.id) er = ctx.erAtor;
  else {
    const seg = await db.obter<Segredo>("combate_segredos", id, "participante_id");
    if (!seg) throw new ErroRegra(404, "Estado do alvo não encontrado.");
    er = clonar(seg.estado_real);
  }
  return { part, er, antes: clonar(er) };
}
