import { modificadores as modsDeAtributos } from "../regras/index.js";
import type { ModificadorAtributo, Atributo } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { BibliotecaItem, Chamador, Item, Personagem, Relogio } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem } from "./estado.ts";

export interface EntradaModificador {
  /** Chave de uma regra de modificador da biblioteca (tipo "modificador"); substitui os campos abaixo. */
  regra?: string;
  nome?: string;
  tipo?: ModificadorAtributo["tipo"];
  efeitos?: Array<{ atributo: Atributo; valor: number }>;
  /** Duração em segundos do relógio da campanha; sem valor, dura até o mestre remover. */
  duracao_s?: number;
}

async function carregar(db: Db, ch: Chamador, personagemId: string) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre cria ou remove modificadores.");
  const pj = await db.obter<Personagem>("personagens", personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const itens = await db.listar<Item>("itens", { personagem_id: pj.id });
  const [rel] = await db.listar<Relogio>("relogios", { campanha_id: pj.campanha_id });
  return { pj, itens, agoraS: rel ? Number(rel.relogio_s) : undefined };
}

function resumo(pj: Personagem, itens: Item[], mods: ModificadorAtributo[], agoraS?: number) {
  const efetivos = atributosDoPersonagem({ ...pj, modificadores: mods }, itens, agoraS);
  return { atributosEfetivos: efetivos, mods: modsDeAtributos(efetivos, pj.andar_atual ?? 0) };
}

/** Buff, debuff ou regra do mestre que altera atributos; os mods do andar são recalculados em cima. */
export async function aplicarModificador(db: Db, ch: Chamador, personagemId: string, e: EntradaModificador) {
  const { pj, itens, agoraS } = await carregar(db, ch, personagemId);
  let nome = e.nome;
  let tipo = e.tipo ?? "regra";
  let efeitos = e.efeitos ?? [];
  let origem: string | undefined;
  if (e.regra) {
    const [b] = await db.listar<BibliotecaItem>("biblioteca", { campanha_id: pj.campanha_id, tipo: "modificador", chave: e.regra });
    if (!b) throw new ErroRegra(404, `Regra de modificador "${e.regra}" não existe.`);
    nome = b.nome;
    tipo = (b.dados.tipo ?? "regra") as ModificadorAtributo["tipo"];
    efeitos = (b.dados.efeitos ?? []) as typeof efeitos;
    origem = `regra:${b.chave}`;
  }
  if (!nome?.trim()) throw new ErroRegra(422, "Informe o nome do modificador.");
  if (efeitos.length === 0 || efeitos.some((x) => !Number.isFinite(x.valor) || x.valor === 0)) throw new ErroRegra(422, "Informe ao menos um efeito com valor diferente de zero.");
  const atual = pj.modificadores ?? [];
  const novo: ModificadorAtributo = {
    id: `mod_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, nome: nome.trim(), tipo, efeitos, origem,
    ate_s: e.duracao_s && agoraS !== undefined ? agoraS + e.duracao_s : null,
  };
  const antes = resumo(pj, itens, atual, agoraS);
  const lista = [...atual, novo];
  await db.atualizar("personagens", pj.id, { modificadores: lista });
  if (pj.dono_id) await db.inserir("eventos", { campanha_id: pj.campanha_id, tipo: "modificador_aplicado", visibilidade: "selecionados", visivel_para: [pj.dono_id], dados: { personagem: pj.id, nome: novo.nome, efeitos } });
  return { id: novo.id, antes, depois: resumo(pj, itens, lista, agoraS) };
}

export async function removerModificador(db: Db, ch: Chamador, personagemId: string, id: string) {
  const { pj, itens, agoraS } = await carregar(db, ch, personagemId);
  const atual = pj.modificadores ?? [];
  if (!atual.some((m) => m.id === id)) throw new ErroRegra(404, "Modificador não encontrado na ficha.");
  const lista = atual.filter((m) => m.id !== id);
  await db.atualizar("personagens", pj.id, { modificadores: lista });
  return { depois: resumo(pj, itens, lista, agoraS) };
}
