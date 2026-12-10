import { iniciativa, manaPorTurno, mod, ordenarIniciativa } from "../regras/index.js";
import type { Rng } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type {
  BibliotecaItem, Campanha, Chamador, Combate, CondicaoAtiva, CriaturaDados, EstadoReal, HabilidadeSnapshot,
  Item, Participante, Personagem, PersonagemHabilidade, Relogio, Segredo,
} from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { estadoPublico, montarEstadoCriatura, montarEstadoPersonagem, relogioAgora } from "./estado.ts";
import { aplicarMarcasDeCombate } from "./marcas.ts";
import { baseDaHabilidade } from "./melhorias.ts";
import { processarMorte } from "./mortes.ts";
import type { MorteEmCombate } from "./mortes.ts";

const exigirMestre = (ch: Chamador) => {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre controla o combate.");
};
const clonar = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const SLOTS_CHEIOS = { acao: true, movimento: true, reacao: true };

async function carregar(db: Db, combateId: string) {
  const combate = await db.obter<Combate>("combates", combateId);
  if (!combate) throw new ErroRegra(404, "Combate não encontrado.");
  const campanha = await db.obter<Campanha>("campanhas", combate.campanha_id);
  if (!campanha) throw new ErroRegra(404, "Campanha não encontrada.");
  return { combate, campanha };
}

async function snapshotHabilidades(db: Db, personagemId: string): Promise<HabilidadeSnapshot[]> {
  const linhas = await db.listar<PersonagemHabilidade>("personagem_habilidades", { personagem_id: personagemId });
  const out: HabilidadeSnapshot[] = [];
  for (const l of linhas) {
    const b = await baseDaHabilidade(db, l);
    out.push({
      id: l.id, nome: b.nome, termos: b.termos, tier: b.tier, andar_criacao: b.andarCriacao ?? 0, intensidade: b.intensidade,
      recarga: b.recarga, bloqueada: l.bloqueada, upgrades: l.upgrades ?? [], nivel: l.nivel,
    });
  }
  return out;
}

export type NovoParticipante =
  | { personagemId: string }
  | { criaturaId: string; qtd?: number; nome?: string; desespero?: number };

export async function adicionarParticipantes(db: Db, ch: Chamador, combateId: string, itens: NovoParticipante[]) {
  exigirMestre(ch);
  const { combate } = await carregar(db, combateId);
  if (combate.estado !== "preparando") throw new ErroRegra(409, "Só é possível adicionar participantes antes de iniciar.");
  const criados: Participante[] = [];
  const agoraS = await relogioAgora(db, combate.campanha_id);
  for (const it of itens) {
    if ("personagemId" in it) {
      const p = await db.obter<Personagem>("personagens", it.personagemId);
      if (!p || p.campanha_id !== combate.campanha_id) throw new ErroRegra(404, "Personagem não encontrado.");
      if (p.estado !== "vivo") throw new ErroRegra(409, `${p.nome} está em morte verdadeira.`);
      if (p.atributos_confirmados === false) throw new ErroRegra(409, `${p.nome} ainda não confirmou os atributos.`);
      if (p.andar_atual !== undefined && p.andar_atual !== combate.andar) throw new ErroRegra(409, `${p.nome} está no andar ${p.andar_atual}, e o combate acontece no andar ${combate.andar}.`);
      const itensP = await db.listar<Item>("itens", { personagem_id: p.id });
      const er = montarEstadoPersonagem(p, await snapshotHabilidades(db, p.id), itensP, combate.andar, agoraS);
      const tipo = p.tipo === "npc" ? "npc" : "pj";
      const part = await db.inserir<Participante>("combate_participantes", {
        combate_id: combate.id, personagem_id: p.id, criatura_id: null, nome: p.nome, tipo, iniciativa: 0,
        per: p.atributos.PER, ordem: 0, visivel: true, estado_publico: estadoPublico(tipo, er), slots: { ...SLOTS_CHEIOS }, recargas: {},
      });
      await db.inserir("combate_segredos", { participante_id: part.id, estado_real: er });
      criados.push(part);
    } else {
      const b = await db.obter<BibliotecaItem>("biblioteca", it.criaturaId);
      if (!b || b.tipo !== "criatura" || b.campanha_id !== combate.campanha_id) throw new ErroRegra(404, "Criatura não encontrada na biblioteca.");
      const dados = b.dados as unknown as CriaturaDados;
      const qtd = Math.min(20, Math.max(1, it.qtd ?? 1));
      for (let i = 1; i <= qtd; i++) {
        const er = montarEstadoCriatura(dados, combate.andar, it.desespero);
        const nome = qtd > 1 ? `${it.nome ?? b.nome} #${i}` : (it.nome ?? b.nome);
        const tipo = dados.nomeado ? "npc" : "monstro";
        const part = await db.inserir<Participante>("combate_participantes", {
          combate_id: combate.id, personagem_id: null, criatura_id: b.id, nome, tipo, iniciativa: 0,
          per: er.atributos.PER, ordem: 0, visivel: true, estado_publico: estadoPublico(tipo, er), slots: { ...SLOTS_CHEIOS }, recargas: {},
        });
        await db.inserir("combate_segredos", { participante_id: part.id, estado_real: er });
        criados.push(part);
      }
    }
  }
  return { participantes: criados.map((p) => ({ id: p.id, nome: p.nome, tipo: p.tipo })) };
}

/** Início de turno: recargas −1, slots, mana, dano contínuo, efeitos de controle e duração das condições. */
export function inicioDeTurno(part: Participante, er: EstadoReal, andar: number) {
  const e = clonar(er);
  const recargas: Record<string, number> = {};
  for (const [k, v] of Object.entries(part.recargas)) if (v - 1 > 0) recargas[k] = v - 1;
  const slots = { ...SLOTS_CHEIOS };
  const tem = (id: string) => e.condicoes.some((c) => c.id === id);

  e.mana = Math.min(e.manaMax, e.mana + manaPorTurno(e.manaMax, mod(e.atributos.VON, andar)));
  let dano = 0;
  const fontesDano: string[] = [];
  for (const c of e.condicoes) if (c.danoPorTurno) { dano += c.danoPorTurno; if (c.fonte) fontesDano.push(c.fonte); }
  e.vida = Math.max(0, e.vida - dano);

  if (tem("paralisado")) { slots.acao = false; slots.movimento = false; }
  if (tem("sonolento")) slots.acao = false;
  if (tem("atordoado")) { slots.acao = false; slots.reacao = false; }
  if (tem("eletrizante")) slots.reacao = false;

  e.condicoes = e.condicoes.map((c): CondicaoAtiva => ({ ...c, turnos: c.turnos - 1 })).filter((c) => c.turnos > 0);
  if (e.absorcao) { e.absorcao = { ...e.absorcao, turnos: e.absorcao.turnos - 1 }; if (e.absorcao.turnos <= 0) e.absorcao = null; }
  let morreu = false;
  if (e.vida <= 0 && !e.morto) { e.morto = true; e.condicoes = []; morreu = true; }
  return { er: e, slots, recargas, dano, morreu, fontesDano };
}

export async function iniciarCombate(db: Db, ch: Chamador, combateId: string, rng: Rng) {
  exigirMestre(ch);
  const { combate } = await carregar(db, combateId);
  if (combate.estado !== "preparando") throw new ErroRegra(409, "O combate já foi iniciado.");
  const partes = await db.listar<Participante>("combate_participantes", { combate_id: combate.id });
  if (partes.length < 2) throw new ErroRegra(422, "Adicione ao menos dois participantes.");
  const segs = new Map<string, Segredo>();
  for (const p of partes) segs.set(p.id, (await db.obter<Segredo>("combate_segredos", p.id, "participante_id"))!);

  const rolados = partes.map((p) => {
    const er = segs.get(p.id)!.estado_real;
    return { id: p.id, ini: iniciativa(rng, mod(er.atributos.AGI, combate.andar)), per: er.atributos.PER };
  });
  const ordem = ordenarIniciativa(rolados, rng);
  const primeiro = partes.find((p) => p.id === ordem[0]!.id)!;
  const ini = inicioDeTurno({ ...primeiro, recargas: {} }, segs.get(primeiro.id)!.estado_real, combate.andar);

  const participantes = ordem.map((o, i) => ({
    id: o.id, iniciativa: o.ini, ordem: i,
    ...(i === 0 ? { slots: ini.slots, recargas: ini.recargas, estado_publico: estadoPublico(primeiro.tipo, ini.er) } : {}),
  }));
  const rev = await db.rpc<number>("aplicar_acao_combate", {
    p_combate: combate.id, p_rev: combate.rev,
    p_resultado: {
      combate: { estado: "ativo", rodada: 1, turno_atual: 0 },
      participantes,
      segredos: [{ participante_id: primeiro.id, estado_real: ini.er }],
      eventos: [
        { autor_id: ch.usuarioId, tipo: "combate_iniciado", visibilidade: "publico", dados: { ordem: ordem.map((o) => partes.find((p) => p.id === o.id)!.nome) } },
      ],
    },
  }, "servidor");
  return { rev, ordem: ordem.map((o) => ({ id: o.id, nome: partes.find((p) => p.id === o.id)!.nome, iniciativa: o.ini })) };
}

export async function proximoTurno(db: Db, ch: Chamador, combateId: string) {
  exigirMestre(ch);
  const { combate, campanha } = await carregar(db, combateId);
  if (combate.estado !== "ativo") throw new ErroRegra(409, "O combate não está ativo.");
  const partes = (await db.listar<Participante>("combate_participantes", { combate_id: combate.id })).sort((a, b) => a.ordem - b.ordem);
  const segs = new Map<string, Segredo>();
  for (const p of partes) segs.set(p.id, (await db.obter<Segredo>("combate_segredos", p.id, "participante_id"))!);

  let idx = combate.turno_atual;
  let rodada = combate.rodada;
  let virou = false;
  for (let i = 0; i < partes.length; i++) {
    idx += 1;
    if (idx >= partes.length) { idx = 0; rodada += 1; virou = true; }
    if (!segs.get(partes[idx]!.id)!.estado_real.morto) break;
    if (i === partes.length - 1) throw new ErroRegra(409, "Todos os participantes estão derrotados: encerre o combate.");
  }

  const part = partes[idx]!;
  const t = inicioDeTurno(part, segs.get(part.id)!.estado_real, combate.andar);
  const personagens = part.personagem_id ? [{ id: part.personagem_id, vida_atual: t.er.vida, mana_atual: t.er.mana }] : [];
  const rev = await db.rpc<number>("aplicar_acao_combate", {
    p_combate: combate.id, p_rev: combate.rev,
    p_resultado: {
      combate: { rodada, turno_atual: idx },
      participantes: [{ id: part.id, slots: t.slots, recargas: t.recargas, estado_publico: estadoPublico(part.tipo, t.er) }],
      segredos: [{ participante_id: part.id, estado_real: t.er }],
      personagens,
      eventos: [{ autor_id: ch.usuarioId, tipo: "turno", visibilidade: "publico", dados: { de: part.nome, rodada, dano_continuo: t.dano } }],
    },
  }, "servidor");

  if (virou) {
    const [relogio] = await db.listar<Relogio>("relogios", { campanha_id: campanha.id });
    if (relogio) await db.rpc("avancar_relogio", { p_campanha: campanha.id, p_segundos: relogio.s_por_turno, p_motivo: "rodada" }, "usuario");
  }
  if (t.morreu) {
    const fonte = t.fontesDano[0] ? partes.find((p) => p.id === t.fontesDano[0]) : undefined;
    const m: MorteEmCombate = { alvo: part, estadoAlvo: t.er, autor: fonte ? { part: fonte, er: segs.get(fonte.id)!.estado_real } : undefined };
    await processarMorte(db, campanha, m);
  }
  return { rev, rodada, turnoDe: part.nome, slots: t.slots, danoContinuo: t.dano, morreu: t.morreu };
}

export async function encerrarCombate(db: Db, ch: Chamador, combateId: string) {
  exigirMestre(ch);
  const { combate } = await carregar(db, combateId);
  if (combate.estado === "encerrado") throw new ErroRegra(409, "O combate já foi encerrado.");
  const partes = await db.listar<Participante>("combate_participantes", { combate_id: combate.id });
  const personagens: Array<Record<string, unknown>> = [];
  for (const p of partes) {
    if (!p.personagem_id) continue;
    const s = await db.obter<Segredo>("combate_segredos", p.id, "participante_id");
    if (s && !s.estado_real.morto) personagens.push({ id: p.personagem_id, vida_atual: s.estado_real.vida, mana_atual: s.estado_real.mana });
  }
  const rev = await db.rpc<number>("aplicar_acao_combate", {
    p_combate: combate.id, p_rev: combate.rev,
    p_resultado: {
      combate: { estado: "encerrado" }, personagens,
      eventos: [{ autor_id: ch.usuarioId, tipo: "combate_encerrado", visibilidade: "publico", dados: {} }],
    },
  }, "servidor");
  const subidas = await aplicarMarcasDeCombate(db, combate.id);
  return { rev, habilidadesQueSubiram: subidas };
}
