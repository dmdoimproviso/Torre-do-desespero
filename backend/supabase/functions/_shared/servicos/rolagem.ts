import {
  ATRIBUTOS, bonusEspecializacao, cdDaDificuldade, especializacoesAplicaveis, maestria, mod, rolarFormula, rolarTesteDetalhado, DIFICULDADES,
} from "../regras/index.js";
import type { Atributo, ComponenteTeste, Dificuldade, Modo, Rng } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { BibliotecaItem, Campanha, Chamador, Item, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem, relogioAgora } from "./estado.ts";

export interface EntradaRolagem {
  campanhaId: string;
  tipo: "formula" | "teste" | "modelo";
  personagemId?: string;
  formula?: string;
  /** Chave de um modelo de rolagem da biblioteca (tipo "rolagem"). */
  modelo?: string;
  atributo?: Atributo;
  dificuldade?: Dificuldade;
  /** Só o mestre: CD numérica, vantagem ou desvantagem, bônus extra, contexto extra e destinatários. */
  cd?: number;
  modo?: Modo;
  bonusExtra?: number;
  tagsExtra?: string[];
  rotulo?: string;
  visibilidade?: "publico" | "mestre" | "selecionados";
  visivelPara?: string[];
}

const NOMES: Record<string, string> = {
  FOR: "Força", RES: "Resistência", FUR: "Furtividade", AGI: "Agilidade", MAN: "Manejo", SOB: "Sobrevivência", VON: "Vontade",
  CAR: "Carisma", INT: "Inteligência", CON: "Conhecimento", PER: "Percepção",
};

/**
 * Rola no servidor (dados seguros) e registra no log da mesa.
 *  - fórmula livre: dados, contas, manter/descartar, explosão, contagem de sucessos, repetição e @variáveis da ficha;
 *  - modelo: uma fórmula pronta do mestre, com contexto para a especialização;
 *  - teste: d20 + mod do atributo no andar + maestria + especialização (+ extra) contra a CD, com a conta aberta.
 */
export async function rolar(db: Db, ch: Chamador, e: EntradaRolagem, rng: Rng) {
  if (ch.papel === "observador") throw new ErroRegra(403, "Observadores não rolam dados.");
  const mestre = ehMestre(ch.papel);
  if (!mestre) {
    if (e.cd !== undefined || (e.modo && e.modo !== "normal") || e.bonusExtra || (e.tagsExtra?.length ?? 0) > 0 || e.visibilidade === "selecionados") {
      throw new ErroRegra(403, "Só o mestre define CD numérica, vantagem, bônus extra, contexto e destinatários.");
    }
  }
  const visibilidade = e.visibilidade ?? "publico";
  if (visibilidade === "selecionados" && (e.visivelPara?.length ?? 0) === 0) throw new ErroRegra(422, "Escolha para quem o resultado aparece.");

  const campanha = await db.obter<Campanha>("campanhas", e.campanhaId);
  if (!campanha) throw new ErroRegra(404, "Campanha não encontrada.");

  // ----- ficha que rola -----
  let pj: Personagem | null = null;
  if (e.personagemId) {
    pj = await db.obter<Personagem>("personagens", e.personagemId);
    if (!pj || pj.campanha_id !== campanha.id) throw new ErroRegra(404, "Personagem não encontrado.");
    if (!mestre && (pj.dono_id !== ch.usuarioId || pj.controle !== "jogador")) throw new ErroRegra(403, "Esta ficha não é sua.");
  } else {
    [pj = null] = await db.listar<Personagem>("personagens", { campanha_id: campanha.id, dono_id: ch.usuarioId, tipo: "pj" });
  }
  if (pj && !pj.atributos_confirmados) pj = null;

  // ----- modelo da biblioteca -----
  let formula = e.formula;
  let rotulo = e.rotulo?.trim();
  let tags: string[] = [...(e.tagsExtra ?? [])];
  if (e.tipo === "modelo") {
    const [m] = await db.listar<BibliotecaItem>("biblioteca", { campanha_id: campanha.id, tipo: "rolagem", chave: e.modelo ?? "" });
    if (!m) throw new ErroRegra(404, "Modelo de rolagem não encontrado.");
    if (!mestre && !m.publico) throw new ErroRegra(403, "Este modelo não está disponível para você.");
    formula = m.dados.formula as string;
    rotulo = rotulo || m.nome;
    tags = [...((m.dados.tags as string[]) ?? []), ...tags];
  }

  // ----- contexto da ficha -----
  const itens = pj ? await db.listar<Item>("itens", { personagem_id: pj.id }) : [];
  const andar = pj?.andar_atual ?? campanha.andar_atual;
  const atrs = pj ? atributosDoPersonagem(pj, itens, await relogioAgora(db, campanha.id)) : null;
  const esps = pj?.especializacoes ?? [];
  const modReferencia = Number((campanha.configuracao as any)?.mod_referencia ?? 0);

  let dados: Record<string, unknown>;
  if (e.tipo === "teste") {
    if (!pj || !atrs) throw new ErroRegra(422, "Você precisa de uma ficha com atributos confirmados para testar atributos.");
    if (!e.atributo || !ATRIBUTOS.includes(e.atributo)) throw new ErroRegra(422, "Escolha o atributo do teste.");
    const contexto = ["teste", e.atributo.toLowerCase(), ...tags];
    const espBonus = bonusEspecializacao(especializacoesAplicaveis(esps, e.atributo, contexto), pj.nivel);
    const componentes: ComponenteTeste[] = [
      { nome: `Mod ${NOMES[e.atributo]}`, valor: mod(atrs[e.atributo], andar) },
      { nome: "Maestria", valor: maestria(pj.nivel) },
    ];
    if (espBonus !== 0) componentes.push({ nome: "Especialização", valor: espBonus });
    if (e.bonusExtra) componentes.push({ nome: "Extra", valor: e.bonusExtra });
    let cd = e.cd;
    if (cd === undefined && e.dificuldade) {
      if (!DIFICULDADES[e.dificuldade]) throw new ErroRegra(422, "Dificuldade desconhecida.");
      cd = cdDaDificuldade(e.dificuldade, modReferencia);
    }
    const t = rolarTesteDetalhado(rng, { componentes, cd, modo: e.modo });
    dados = { tipo: "teste", atributo: e.atributo, rotulo: rotulo || `Teste de ${NOMES[e.atributo]}`, dificuldade: e.dificuldade ? DIFICULDADES[e.dificuldade].rotulo : undefined, teste: t };
  } else {
    if (!formula?.trim()) throw new ErroRegra(422, "Escreva uma fórmula, por exemplo 2d6+3.");
    const vars: Record<string, number> = { andar };
    if (pj && atrs) {
      for (const a of ATRIBUTOS) { vars[a] = atrs[a]; vars[`mod${a}`] = mod(atrs[a], andar); }
      vars.maestria = maestria(pj.nivel);
      vars.nivel = pj.nivel;
      const contexto = ["rolagem", ...tags];
      vars.esp = bonusEspecializacao(esps.filter((x) => (x.tags ?? []).every((t) => contexto.includes(t))), pj.nivel);
    }
    const r = rolarFormula(rng, formula, vars);
    if (!r.ok) throw new ErroRegra(422, r.erro);
    dados = { tipo: e.tipo, rotulo: rotulo || formula.trim(), formula: r.formula, resultado: { repeticoes: r.repeticoes, lista: r.lista, total: r.total, variaveis: r.variaveis } };
  }

  const autor = mestre ? "Mestre" : pj?.nome ?? "Jogador";
  const completo: Record<string, any> = { ...dados, autor, personagemNome: pj?.nome ?? null, oculta: visibilidade !== "publico" };
  const evento = await db.inserir<{ id: number | string }>("eventos", {
    campanha_id: campanha.id, autor_id: ch.usuarioId, tipo: "rolagem", visibilidade,
    visivel_para: visibilidade === "selecionados" ? e.visivelPara ?? [] : [], dados: completo,
  });
  return { ok: true as const, eventoId: evento.id, ...completo } as { ok: true; eventoId: number | string } & Record<string, any>;
}
