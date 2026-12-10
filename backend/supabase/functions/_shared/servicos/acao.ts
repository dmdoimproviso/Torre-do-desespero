import {
  bonusCobertura, bonusEspecializacao, cdEfeito, compilarHabilidade, especializacoesAplicaveis, esquiva, mod, resolverTeste, TERMOS,
} from "../regras/index.js";
import type { Cobertura, Efeito, Modo, Rng, TipoDano } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Chamador, CondicaoAtiva, EstadoReal, Participante } from "../tipos.ts";
import { carregarAlvo, carregarContextoDeAcao } from "./contexto.ts";
import type { AlvoCarregado } from "./contexto.ts";
import { aplicarDano } from "./dano.ts";
import { estadoPublico } from "./estado.ts";
import { processarMorte } from "./mortes.ts";
import type { MorteEmCombate } from "./mortes.ts";

export interface EntradaUso {
  combateId: string;
  participanteId: string;
  habilidadeId: string;
  alvoIds: string[];
  /** Só o mestre define vantagem, desvantagem, cobertura e o contexto das especializações. */
  modo?: Modo;
  coberturas?: Record<string, Cobertura>;
  tagsExtra?: string[];
}

export interface ResultadoAlvo {
  alvo: string;
  nome: string;
  acertou: boolean;
  critico: boolean;
  dano: number;
  absorvido: number;
  derrotado: boolean;
  condicoesAplicadas: string[];
  resistiu: string[];
  /** Só o mestre recebe. */
  detalhe?: Record<string, unknown>;
}

export interface ResultadoUso {
  ok: true;
  rev: number;
  habilidade: string;
  preparando?: boolean;
  gastos: { mana: number; slot: string };
  alvos: ResultadoAlvo[];
  avisos: string[];
  rolagem?: { dado: number; bonus: number; total: number };
}

export function efeitosDe(termos: string[]): Efeito[] {
  return termos.flatMap((id) => {
    const t = TERMOS.get(id);
    return t && t.categoria === "EFEITO" ? [t as Efeito] : [];
  });
}

export function adicionarCondicao(lista: CondicaoAtiva[], nova: CondicaoAtiva): CondicaoAtiva[] {
  // Nenhuma condição empilha: reaplicar renova pelo maior valor.
  const existente = lista.find((c) => c.id === nova.id);
  if (!existente) return [...lista, nova];
  return lista.map((c) => (c.id === nova.id
    ? { ...c, turnos: Math.max(c.turnos, nova.turnos), danoPorTurno: Math.max(c.danoPorTurno ?? 0, nova.danoPorTurno ?? 0), fonte: nova.fonte ?? c.fonte }
    : c));
}

export function validarParametrosDoMestre(mestre: boolean, e: { modo?: Modo; coberturas?: unknown; tagsExtra?: unknown }) {
  if (!mestre && (e.modo || e.coberturas || e.tagsExtra)) throw new ErroRegra(403, "Só o mestre define vantagem, desvantagem, cobertura e contexto.");
}

/** Estado público e personagens a sincronizar depois de uma ação. */
export function montarAtualizacoes(
  ator: Participante, erAtor: EstadoReal, alvos: Array<{ part: Participante; er: EstadoReal }>,
  extraAtor: Record<string, unknown>,
) {
  const participantes: Record<string, unknown>[] = [{ id: ator.id, ...extraAtor, estado_publico: estadoPublico(ator.tipo, erAtor) }];
  const segredos: Record<string, unknown>[] = [{ participante_id: ator.id, estado_real: erAtor }];
  const personagens: Record<string, unknown>[] = [];
  const registrar = (p: Participante, er: EstadoReal) => {
    if (p.personagem_id) personagens.push({ id: p.personagem_id, vida_atual: er.vida, mana_atual: er.mana });
  };
  registrar(ator, erAtor);
  for (const a of alvos) {
    if (a.part.id === ator.id) continue;
    participantes.push({ id: a.part.id, estado_publico: estadoPublico(a.part.tipo, a.er) });
    segredos.push({ participante_id: a.part.id, estado_real: a.er });
    registrar(a.part, a.er);
  }
  return { participantes, segredos, personagens };
}

export async function usarHabilidade(db: Db, ch: Chamador, e: EntradaUso, rng: Rng): Promise<ResultadoUso> {
  const ctx = await carregarContextoDeAcao(db, ch, e.combateId, e.participanteId);
  const { combate, campanha, ator, erAtor, mestre } = ctx;
  validarParametrosDoMestre(mestre, e);

  const hab = erAtor.habilidades.find((h) => h.id === e.habilidadeId);
  if (!hab) throw new ErroRegra(404, "Habilidade não encontrada neste participante.");
  if (hab.bloqueada) throw new ErroRegra(409, "Habilidade bloqueada.");
  const c = compilarHabilidade({
    termos: hab.termos, tier: hab.tier, andarCriacao: hab.andar_criacao, intensidade: hab.intensidade, recarga: hab.recarga, upgrades: hab.upgrades,
  });
  if (!c.valida) throw new ErroRegra(422, "Habilidade inválida.", c.erros);
  const custoMana = c.mana ?? 0;

  // ----- turno, slots, recarga -----
  const slots = { ...ator.slots };
  if (c.slot === "reacao") {
    if (ctx.meuTurno) throw new ErroRegra(409, "Reações são usadas fora do seu turno.");
    if (!slots.reacao) throw new ErroRegra(409, "Você já usou a reação nesta rodada.");
    slots.reacao = false;
  } else {
    if (!ctx.meuTurno) throw new ErroRegra(409, "Não é o seu turno.");
    if (!slots.acao) throw new ErroRegra(409, "Você já usou a ação neste turno.");
    slots.acao = false;
    if (c.slot === "acao+movimento") {
      if (!slots.movimento) throw new ErroRegra(409, "Esta habilidade exige ação e movimento.");
      slots.movimento = false;
    }
  }
  if ((ator.recargas[hab.id] ?? 0) > 0) throw new ErroRegra(409, `Em recarga por mais ${ator.recargas[hab.id]} turno(s).`);
  if (erAtor.condicoes.some((x) => x.id === "silenciado") && c.atributoAcerto === "INT") throw new ErroRegra(409, "Silenciado: sem habilidades mágicas.");

  const avisos: string[] = [];
  const antesAtor = { mana: erAtor.mana, vida: erAtor.vida };

  // ----- preparo (Carregado): a 1ª vez prepara; a seguinte dispara -----
  if ((c.preparoTurnos ?? 0) > 0 && erAtor.preparando?.habilidade !== hab.id) {
    erAtor.preparando = { habilidade: hab.id };
    const rev = await db.rpc<number>("aplicar_acao_combate", {
      p_combate: combate.id, p_rev: combate.rev,
      p_resultado: {
        participantes: [{ id: ator.id, slots, estado_publico: estadoPublico(ator.tipo, erAtor) }],
        segredos: [{ participante_id: ator.id, estado_real: erAtor }],
        eventos: [{ autor_id: ch.usuarioId, tipo: "preparo", visibilidade: "publico", dados: { ator: ator.nome, habilidade: hab.nome } }],
      },
    }, "servidor");
    return { ok: true, rev, habilidade: hab.nome, preparando: true, gastos: { mana: 0, slot: c.slot ?? "acao" }, alvos: [], avisos: ["Habilidade preparada: use-a no próximo turno para disparar."] };
  }
  if (erAtor.mana < custoMana) throw new ErroRegra(409, `Mana insuficiente: ${erAtor.mana} de ${custoMana}.`);
  erAtor.mana -= custoMana;
  erAtor.preparando = null;
  // Uso em combate conta como marca de uso (no máximo 3 por cena).
  erAtor.marcasCena[hab.id] = Math.min(3, (erAtor.marcasCena[hab.id] ?? 0) + 1);

  // ----- alvos -----
  let alvoIds = e.alvoIds;
  if (alvoIds.length === 0 && c.resultado !== "dano") alvoIds = [ator.id];
  if (alvoIds.length === 0) throw new ErroRegra(422, "Escolha ao menos um alvo.");
  if (!c.area && alvoIds.length > 1) throw new ErroRegra(422, "Esta habilidade atinge um único alvo.");
  const alvos: AlvoCarregado[] = [];
  for (const id of alvoIds) {
    if (alvos.some((a) => a.part.id === id)) continue;
    const a = await carregarAlvo(db, ctx, id);
    if (c.resultado === "dano" && (a.er.morto || a.er.vida <= 0)) throw new ErroRegra(409, "O alvo já está derrotado.");
    alvos.push(a);
  }

  // ----- rolagem (uma por uso) -----
  const andar = combate.andar;
  let modo: Modo = e.modo ?? "normal";
  if (modo === "normal" && erAtor.condicoes.some((x) => x.id === "amedrontado")) modo = "desvantagem";
  const atr = c.atributoAcerto ?? "MAN";
  const aplicaveis = especializacoesAplicaveis(erAtor.especializacoes, atr, [...(c.tags ?? []), ...(e.tagsExtra ?? [])]);
  const bonusEsp = bonusEspecializacao(aplicaveis, erAtor.nivel);
  const modAtq = mod(erAtor.atributos[atr], andar);
  const bonus = modAtq + erAtor.maestria + bonusEsp;
  const rolagem = resolverTeste(rng, bonus, 0, modo);
  const cdFx = cdEfeito(modAtq, erAtor.maestria);
  const efeitos = efeitosDe([...hab.termos, ...(c.efeitosExtras ?? [])]);
  const enfraquecido = erAtor.condicoes.some((x) => x.id === "enfraquecido") ? 0.75 : 1;

  const resultados: ResultadoAlvo[] = [];
  const mortes: MorteEmCombate[] = [];

  for (const a of alvos) {
    const r: ResultadoAlvo = { alvo: a.part.id, nome: a.part.nome, acertou: true, critico: false, dano: 0, absorvido: 0, derrotado: false, condicoesAplicadas: [], resistiu: [] };
    const aplicarEfeitos = (critico: boolean) => {
      for (const ef of efeitos) {
        const nomeCond = ef.condicao ?? ef.id.replace("efe_", "");
        if (ef.id === "efe_purificador") {
          a.er.condicoes = a.er.condicoes.slice(1);
          r.condicoesAplicadas.push("purificado");
          continue;
        }
        if (ef.teste) {
          const espDef = bonusEspecializacao(especializacoesAplicaveis(a.er.especializacoes, ef.teste, [nomeCond, "efeito"]), a.er.nivel);
          const bonusDef = mod(a.er.atributos[ef.teste], andar) + a.er.maestria + espDef;
          if (resolverTeste(rng, bonusDef, cdFx).sucesso) { r.resistiu.push(nomeCond); continue; }
        }
        const base = ef.duracao ?? (ef.id === "efe_protetor" ? 2 : 1);
        const turnos = base + (c.duracaoExtra ?? 0) + (critico && ef.papel === "controle" ? 1 : 0);
        const dot = ef.P ? Math.round(((c.danoContinuo ?? 0) * (critico ? 1.5 : 1)) / Math.max(1, ef.duracao ?? 2)) : undefined;
        a.er.condicoes = adicionarCondicao(a.er.condicoes, { id: ef.id === "efe_protetor" ? "protegido" : nomeCond, turnos, danoPorTurno: dot, fonte: ator.id });
        r.condicoesAplicadas.push(nomeCond);
      }
    };

    if (c.resultado === "absorcao") {
      a.er.absorcao = { pontos: (a.er.absorcao?.pontos ?? 0) + (c.dano ?? 0), turnos: c.slot === "reacao" ? 1 : 2 };
      aplicarEfeitos(false);
      resultados.push(r);
      continue;
    }
    if (c.resultado === "zona") {
      avisos.push("Parede e Muralha ainda não têm efeito mecânico no mapa; registrado apenas no log.");
      resultados.push(r);
      continue;
    }

    // dano
    const esq = esquiva(mod(a.er.atributos.AGI, andar), a.er.limiteModAGI, a.er.bonusEsquiva);
    const bCob = bonusCobertura(e.coberturas?.[a.part.id] ?? "nenhuma");
    if (bCob === null) throw new ErroRegra(422, `${a.part.nome} está em cobertura total e não pode ser alvo direto.`);
    const cd = esq + bCob;
    r.acertou = rolagem.dado + bonus >= cd;
    r.critico = r.acertou && rolagem.dado >= 20;
    const metade = !r.acertou && c.area === true;
    if (!r.acertou && !metade) { resultados.push({ ...r, detalhe: mestre ? { cd, total: rolagem.dado + bonus } : undefined }); continue; }

    const danoBase = (c.dano ?? 0) * enfraquecido * (metade ? 0.5 : 1);
    const partes = (c.tiposDano ?? []).map((t) => ({
      bruto: danoBase * t.fracao,
      tipo: (t.tipo === "arma" ? erAtor.tipoDanoArma : t.tipo) as TipoDano,
    }));
    const res = aplicarDano(a.er, partes, { andar, penetracao: c.penetracao, critico: r.critico && !metade });
    r.dano = res.dano;
    r.absorvido = res.absorvido;
    if (!metade && !res.derrotado) aplicarEfeitos(r.critico);
    if (res.derrotado) {
      r.derrotado = true;
      mortes.push({ alvo: a.part, estadoAlvo: a.er, autor: { part: ator, er: erAtor } });
    }
    if (mestre) r.detalhe = { cd, dado: rolagem.dado, bonus, especializacao: bonusEsp, total: rolagem.dado + bonus, danoBruto: Math.round(danoBase), metade };
    resultados.push(r);
  }

  // ----- aplica tudo de uma vez -----
  const novasRecargas = { ...ator.recargas };
  if ((c.recarga ?? 0) > 0) novasRecargas[hab.id] = c.recarga!;
  const { participantes, segredos, personagens } = montarAtualizacoes(ator, erAtor, alvos, { slots, recargas: novasRecargas });
  const publico = {
    ator: ator.nome, habilidade: hab.nome,
    alvos: resultados.map((r) => ({ nome: r.nome, acertou: r.acertou, critico: r.critico, dano: r.dano, derrotado: r.derrotado, condicoes: r.condicoesAplicadas })),
  };
  const rev = await db.rpc<number>("aplicar_acao_combate", {
    p_combate: combate.id, p_rev: combate.rev,
    p_resultado: {
      participantes, segredos, personagens,
      eventos: [
        { autor_id: ch.usuarioId, tipo: "acao", visibilidade: "publico", dados: publico },
        {
          autor_id: ch.usuarioId, tipo: "acao_detalhe", visibilidade: "mestre",
          dados: { ...publico, rolagem: { dado: rolagem.dado, bonus, modo, especializacao: bonusEsp }, cd_efeito: cdFx, mana_gasta: custoMana, resistiram: resultados.map((r) => r.resistiu) },
          antes: { ator: antesAtor, alvos: alvos.map((a) => ({ id: a.part.id, vida: a.antes.vida, absorcao: a.antes.absorcao })) },
          depois: { alvos: alvos.map((a) => ({ id: a.part.id, vida: a.er.vida, absorcao: a.er.absorcao })) },
        },
      ],
    },
  }, "servidor");

  for (const m of mortes) await processarMorte(db, campanha, m);

  return {
    ok: true, rev, habilidade: hab.nome, gastos: { mana: custoMana, slot: c.slot ?? "acao" },
    alvos: mestre ? resultados : resultados.map(({ detalhe: _d, resistiu: _r, ...resto }) => ({ ...resto, resistiu: [] })),
    avisos: [...avisos, "Alcance e posição dependem do mapa (fase 2b)."],
    rolagem: { dado: rolagem.dado, bonus, total: rolagem.dado + bonus },
  };
}
