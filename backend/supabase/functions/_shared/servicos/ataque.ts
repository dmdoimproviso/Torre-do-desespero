import {
  atributoDeAtaque, bonusCobertura, bonusEspecializacao, calcularArma, cdEfeito, danoDesarmado, especializacoesAplicaveis, esquiva,
  mod, resolverTeste, rolarDanoArma, tagsDeAtaque,
} from "../regras/index.js";
import type { Cobertura, Modo, Rng, TipoDano } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Chamador } from "../tipos.ts";
import { adicionarCondicao, montarAtualizacoes, validarParametrosDoMestre } from "./acao.ts";
import type { ResultadoAlvo } from "./acao.ts";
import { carregarAlvo, carregarContextoDeAcao } from "./contexto.ts";
import { aplicarDano } from "./dano.ts";
import type { ParteBruta } from "./dano.ts";
import { processarMorte } from "./mortes.ts";

export interface EntradaAtaque {
  combateId: string;
  participanteId: string;
  alvoId: string;
  /** Arma Versátil empunhada com as duas mãos. */
  duasMaos?: boolean;
  /** Arma Rápida: ataca com o movimento, a 50% do dano. */
  usarMovimento?: boolean;
  modo?: Modo;
  cobertura?: Cobertura;
  tagsExtra?: string[];
}

/**
 * Ataque básico. Mão limpa: teste de FOR e dano 1d4 × FOR ÷ 10. Arma: teste de MAN (INT no foco mágico)
 * e dano pelos dados da arma mais o bônus de rank. O dano nunca soma o modificador.
 */
export async function atacar(db: Db, ch: Chamador, e: EntradaAtaque, rng: Rng) {
  const ctx = await carregarContextoDeAcao(db, ch, e.combateId, e.participanteId);
  const { combate, campanha, ator, erAtor, mestre } = ctx;
  validarParametrosDoMestre(mestre, { modo: e.modo, coberturas: e.cobertura, tagsExtra: e.tagsExtra });
  if (e.alvoId === ator.id) throw new ErroRegra(422, "Escolha outro alvo.");

  const arma = erAtor.armaEquipada?.arma ?? null;
  const calc = arma ? calcularArma(arma) : null;
  const avisos: string[] = [];
  if (calc && calc.erros.length > 0) avisos.push(`Arma com problemas de configuração: ${calc.erros.join(" ")}`);

  // ----- slot -----
  const slots = { ...ator.slots };
  if (!ctx.meuTurno) throw new ErroRegra(409, "Não é o seu turno.");
  const usaMovimento = e.usarMovimento === true;
  if (usaMovimento) {
    if (!calc?.propriedades.includes("rapida")) throw new ErroRegra(422, "Só armas Rápidas atacam com o movimento.");
    if (!slots.movimento) throw new ErroRegra(409, "Você já usou o movimento neste turno.");
    slots.movimento = false;
  } else {
    if (!slots.acao) throw new ErroRegra(409, "Você já usou a ação neste turno.");
    slots.acao = false;
  }

  const alvo = await carregarAlvo(db, ctx, e.alvoId);
  if (alvo.er.morto || alvo.er.vida <= 0) throw new ErroRegra(409, "O alvo já está derrotado.");

  // ----- teste de acerto: FOR (mão limpa), MAN (armas) ou INT (foco mágico) -----
  const andar = combate.andar;
  const atr = atributoDeAtaque(arma?.categoria);
  const nucleo = erAtor.nucleos[0];
  const tipoArma: TipoDano = arma
    ? (arma.categoria === "foco_magico" ? (`magico:${nucleo ?? "puro"}` as TipoDano) : (erAtor.armaEquipada!.tipoDano as TipoDano))
    : "impacto";
  let modo: Modo = e.modo ?? "normal";
  if (modo === "normal" && erAtor.condicoes.some((x) => x.id === "amedrontado")) modo = "desvantagem";
  for (const [k, v] of Object.entries(calc?.exigencia ?? {})) {
    if ((erAtor.atributos as Record<string, number>)[k]! < (v as number)) {
      avisos.push(`Exigência da arma não atendida (${k} ${v}): desvantagem no ataque.`);
      if (modo === "normal") modo = "desvantagem";
    }
  }
  const tags = [...tagsDeAtaque(arma?.categoria, tipoArma), ...(e.tagsExtra ?? [])];
  const bonusEsp = bonusEspecializacao(especializacoesAplicaveis(erAtor.especializacoes, atr, tags), erAtor.nivel);
  const modAtq = mod(erAtor.atributos[atr], andar);
  const bonus = modAtq + erAtor.maestria + bonusEsp + (calc?.precisao ?? 0);
  const rolagem = resolverTeste(rng, bonus, 0, modo);

  const esq = esquiva(mod(alvo.er.atributos.AGI, andar), alvo.er.limiteModAGI, alvo.er.bonusEsquiva);
  const bCob = bonusCobertura(e.cobertura ?? "nenhuma");
  if (bCob === null) throw new ErroRegra(422, `${alvo.part.nome} está em cobertura total e não pode ser alvo direto.`);
  const cd = esq + bCob;
  const r: ResultadoAlvo = {
    alvo: alvo.part.id, nome: alvo.part.nome, acertou: rolagem.dado + bonus >= cd, critico: false, dano: 0, absorvido: 0,
    derrotado: false, condicoesAplicadas: [], resistiu: [],
  };
  r.critico = r.acertou && rolagem.dado >= 20;

  let morte = false;
  let danoBruto = 0;
  if (r.acertou) {
    // dano: dados da arma (mais rank) ou 1d4 × FOR ÷ 10
    const rapido = usaMovimento ? 0.5 : 1;
    const fraco = erAtor.condicoes.some((x) => x.id === "enfraquecido") ? 0.75 : 1;
    const bruto = arma ? rolarDanoArma(rng, arma, e.duasMaos === true) : danoDesarmado(rng, erAtor.atributos.FOR);
    danoBruto = bruto * rapido * fraco;
    const partes: ParteBruta[] = [{ bruto: danoBruto, tipo: tipoArma }];
    if (calc?.propriedades.includes("elemental") && nucleo) partes.push({ bruto: danoBruto * 0.25, tipo: `magico:${nucleo}` as TipoDano });
    const res = aplicarDano(alvo.er, partes, { andar, penetracao: calc?.penetracao ?? 0, critico: r.critico });
    r.dano = res.dano;
    r.absorvido = res.absorvido;
    r.derrotado = res.derrotado;
    morte = res.derrotado;

    // Brutal: 1 vez por alvo por combate, teste de RES ou fica Lento por 1 turno
    if (!res.derrotado && calc?.propriedades.includes("brutal") && !erAtor.brutalUsado.includes(alvo.part.id)) {
      erAtor.brutalUsado.push(alvo.part.id);
      const espDef = bonusEspecializacao(especializacoesAplicaveis(alvo.er.especializacoes, "RES", ["lento", "efeito"]), alvo.er.nivel);
      const t = resolverTeste(rng, mod(alvo.er.atributos.RES, andar) + alvo.er.maestria + espDef, cdEfeito(modAtq, erAtor.maestria));
      if (t.sucesso) r.resistiu.push("lento");
      else {
        alvo.er.condicoes = adicionarCondicao(alvo.er.condicoes, { id: "lento", turnos: 1, fonte: ator.id });
        r.condicoesAplicadas.push("lento");
      }
    }
  }
  if (mestre) r.detalhe = { cd, dado: rolagem.dado, bonus, especializacao: bonusEsp, atributo: atr, total: rolagem.dado + bonus, danoBruto: Math.round(danoBruto), modo };

  const { participantes, segredos, personagens } = montarAtualizacoes(ator, erAtor, [alvo], { slots });
  const publico = { ator: ator.nome, arma: arma ? arma.categoria : "mão limpa", alvo: r.nome, acertou: r.acertou, critico: r.critico, dano: r.dano, derrotado: r.derrotado, condicoes: r.condicoesAplicadas };
  const rev = await db.rpc<number>("aplicar_acao_combate", {
    p_combate: combate.id, p_rev: combate.rev,
    p_resultado: {
      participantes, segredos, personagens,
      eventos: [
        { autor_id: ch.usuarioId, tipo: "ataque", visibilidade: "publico", dados: publico },
        {
          autor_id: ch.usuarioId, tipo: "ataque_detalhe", visibilidade: "mestre",
          dados: { ...publico, rolagem: { dado: rolagem.dado, bonus, modo, atributo: atr, especializacao: bonusEsp }, cd, resistiu: r.resistiu },
          antes: { alvo: { id: alvo.part.id, vida: alvo.antes.vida, absorcao: alvo.antes.absorcao } },
          depois: { alvo: { id: alvo.part.id, vida: alvo.er.vida, absorcao: alvo.er.absorcao } },
        },
      ],
    },
  }, "servidor");
  if (morte) await processarMorte(db, campanha, { alvo: alvo.part, estadoAlvo: alvo.er, autor: { part: ator, er: erAtor } });

  return {
    ok: true as const, rev, atributo: atr, alvo: mestre ? r : { ...r, detalhe: undefined, resistiu: [] },
    rolagem: { dado: rolagem.dado, bonus, total: rolagem.dado + bonus }, avisos: [...avisos, "Alcance e posição dependem do mapa (fase 2b)."],
  };
}
