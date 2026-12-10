import { pontosEspecializacao, custoEspecializacao, validarEspecializacoes } from "../regras/index.js";
import type { Atributo, Especializacao } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Chamador, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";

export type EspecializacoesPorAtributo = Partial<Record<Atributo, Especializacao[]>>;

/** Aba de especializações da ficha: agrupadas pelo atributo a que se referem. */
export function agruparPorAtributo(lista: Especializacao[]): EspecializacoesPorAtributo {
  const out: EspecializacoesPorAtributo = {};
  for (const e of lista) (out[e.atributo] ??= []).push(e);
  return out;
}

const gasto = (lista: Especializacao[]): number => lista.reduce((s, e) => s + custoEspecializacao(e.largura, e.grau), 0);

async function carregar(db: Db, ch: Chamador, personagemId: string): Promise<Personagem> {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre adiciona especializações à ficha.");
  const p = await db.obter<Personagem>("personagens", personagemId);
  if (!p) throw new ErroRegra(404, "Personagem não encontrado.");
  return p;
}

async function gravar(db: Db, p: Personagem, lista: Especializacao[], tipo: string, dados: Record<string, unknown>) {
  const livres = Math.max(0, pontosEspecializacao(p.nivel) - gasto(lista));
  await db.atualizar("personagens", p.id, { especializacoes: lista, pontos_especializacao: livres });
  if (p.dono_id) {
    await db.inserir("eventos", { campanha_id: p.campanha_id, tipo, visibilidade: "selecionados", visivel_para: [p.dono_id], dados: { personagem: p.id, ...dados } });
  }
  return { especializacoes: agruparPorAtributo(lista), pontosLivres: livres };
}

/**
 * O mestre adiciona (ou ajusta o grau de) uma especialização, depois de conversar com o jogador.
 * As regras de largura, pai, teto de nível e pontos são conferidas; `forcar` deixa o mestre passar por cima.
 */
export async function adicionarEspecializacao(db: Db, ch: Chamador, personagemId: string, nova: Especializacao, forcar = false) {
  const p = await carregar(db, ch, personagemId);
  if (!nova.id?.trim() || !nova.nome?.trim()) throw new ErroRegra(422, "Informe id e nome da especialização.");
  const lista = [...(p.especializacoes ?? []).filter((e) => e.id !== nova.id), { ...nova, tags: nova.tags ?? [] }];
  const erros = validarEspecializacoes(lista, p.nivel);
  if (erros.length > 0 && !forcar) throw new ErroRegra(422, "A especialização não cabe nas regras (use forcar para ignorar).", erros);
  const r = await gravar(db, p, lista, "especializacao_adicionada", { especializacao: nova.nome, grau: nova.grau });
  return { ...r, avisos: erros };
}

export async function removerEspecializacao(db: Db, ch: Chamador, personagemId: string, id: string) {
  const p = await carregar(db, ch, personagemId);
  const atual = p.especializacoes ?? [];
  if (!atual.some((e) => e.id === id)) throw new ErroRegra(404, "Especialização não encontrada na ficha.");
  if (atual.some((e) => e.pai === id)) throw new ErroRegra(409, "Remova antes as especializações que dependem desta.");
  return await gravar(db, p, atual.filter((e) => e.id !== id), "especializacao_removida", { id });
}
