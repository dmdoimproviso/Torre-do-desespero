import { penalidadesPorMortes } from "../regras/index.js";
import type { ModificadorAtributo } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Chamador, Item, Personagem, PersonagemHabilidade } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";

function exigirMestre(ch: Chamador) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre aplica penalidades.");
}

async function carregar(db: Db, personagemId: string) {
  const pj = await db.obter<Personagem>("personagens", personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  return pj;
}

/** Sugestão progressiva da tabela padrão, com o que o personagem tem para perder. O mestre decide. */
export async function sugerirPenalidades(db: Db, ch: Chamador, personagemId: string) {
  exigirMestre(ch);
  const pj = await carregar(db, personagemId);
  const itens = await db.listar<Item>("itens", { personagem_id: pj.id });
  const habilidades = await db.listar<PersonagemHabilidade>("personagem_habilidades", { personagem_id: pj.id });
  return {
    mortes: pj.mortes,
    sugestao: penalidadesPorMortes(pj.mortes),
    candidatos: {
      moedas: pj.moedas,
      itensEquipados: itens.filter((i) => i.local === "equipado").map((i) => ({ id: i.id, nome: i.nome, slot: i.slot })),
      itensDaMochila: itens.filter((i) => i.local === "carregado").map((i) => ({ id: i.id, nome: i.nome, quantidade: i.quantidade })),
      habilidades: habilidades.map((h) => ({ id: h.id, nome: h.nome ?? h.id, bloqueada: h.bloqueada })),
    },
  };
}

export interface EntradaPenalidades {
  /** Pontos de Desespero a somar (0 a 100 no total). */
  desespero?: number;
  traco?: { nome: string; descricao: string; modificadores?: Array<{ atributo: ModificadorAtributo["efeitos"][number]["atributo"]; valor: number }> };
  perdaMoedas?: number;
  /** Itens da mochila ou equipados que ficam no local da morte como espólio. */
  perdaItens?: Array<{ id: string; qtd?: number }>;
  bloquearHabilidade?: { id: string; ate: string };
}

/**
 * Aplica o que o mestre decidiu depois de uma morte. O que se perde vira espólio no local da morte
 * (recuperável); só itens da mochila e equipados entram, nunca os guardados.
 */
export async function aplicarPenalidades(db: Db, ch: Chamador, personagemId: string, e: EntradaPenalidades) {
  exigirMestre(ch);
  const pj = await carregar(db, personagemId);
  const sug = penalidadesPorMortes(pj.mortes);
  const avisos: string[] = [];
  const itens = await db.listar<Item>("itens", { personagem_id: pj.id });
  const patch: Record<string, unknown> = {};

  if (e.desespero !== undefined) {
    if (!(e.desespero >= 0 && e.desespero <= 100)) throw new ErroRegra(422, "Desespero de 0 a 100.");
    patch.desespero = Math.min(100, Number(pj.desespero) + e.desespero);
  }
  if (e.traco) {
    if (!e.traco.nome?.trim()) throw new ErroRegra(422, "Informe o nome do traço.");
    const id = `traco_${pj.mortes}_${(pj.tracos ?? []).length + 1}`;
    patch.tracos = [...(pj.tracos ?? []), { id, nome: e.traco.nome.trim(), descricao: e.traco.descricao ?? "", origem: `morte:${pj.mortes}`, modificadores: e.traco.modificadores ?? [] }];
    if (e.traco.modificadores?.length) {
      const mod: ModificadorAtributo = { id: `mod_${id}`, nome: e.traco.nome.trim(), tipo: "debuff", efeitos: e.traco.modificadores, origem: id, ate_s: null };
      patch.modificadores = [...(pj.modificadores ?? []), mod];
    }
  }
  const perdidos: Array<{ nome: string; quantidade: number }> = [];
  if (e.perdaMoedas) {
    if (!Number.isInteger(e.perdaMoedas) || e.perdaMoedas < 1 || e.perdaMoedas > pj.moedas) throw new ErroRegra(422, `Perda de moedas inválida (o personagem tem ${pj.moedas}).`);
    patch.moedas = pj.moedas - e.perdaMoedas;
    if (sug.perdaRecursosMax === 0) avisos.push("Perda de recursos acima do sugerido para esta contagem de mortes.");
    else if (e.perdaMoedas > Math.ceil(pj.moedas * sug.perdaRecursosMax)) avisos.push(`Perda de moedas acima de ${sug.perdaRecursosMax * 100}% do sugerido.`);
  }
  for (const p of e.perdaItens ?? []) {
    const item = itens.find((i) => i.id === p.id);
    if (!item) throw new ErroRegra(404, `Item ${p.id} não está com este personagem.`);
    if (item.local !== "carregado" && item.local !== "equipado") throw new ErroRegra(409, `${item.nome}: só itens da mochila ou equipados podem ser perdidos.`);
    const qtd = Math.min(item.quantidade, Math.max(1, p.qtd ?? item.quantidade));
    if (item.local === "equipado" && !sug.perdaEquipamento) avisos.push(`Perda de equipamento (${item.nome}) acima do sugerido para esta contagem de mortes.`);
    const espolio = { campanha_id: pj.campanha_id, personagem_id: null, biblioteca_id: item.biblioteca_id, nome: item.nome, dados: item.dados, local: "espolio", slot: null, quantidade: qtd, peso_kg: item.peso_kg, visivel_jogadores: false, origem_morte_de: pj.id };
    if (qtd < item.quantidade) await db.atualizar("itens", item.id, { quantidade: item.quantidade - qtd });
    else await db.atualizar("itens", item.id, { personagem_id: null, local: "espolio", slot: null, visivel_jogadores: false, origem_morte_de: pj.id });
    if (qtd < item.quantidade) await db.inserir("itens", espolio);
    perdidos.push({ nome: item.nome, quantidade: qtd });
  }
  if (e.perdaMoedas) {
    await db.inserir("itens", { campanha_id: pj.campanha_id, personagem_id: null, nome: `Moedas de ${pj.nome}`, dados: { tipo: "moedas", quantidade: e.perdaMoedas }, local: "espolio", slot: null, quantidade: 1, peso_kg: e.perdaMoedas / 100, visivel_jogadores: false, origem_morte_de: pj.id });
    perdidos.push({ nome: "Moedas", quantidade: e.perdaMoedas });
  }
  let bloqueada: string | undefined;
  if (e.bloquearHabilidade) {
    const ph = await db.obter<PersonagemHabilidade>("personagem_habilidades", e.bloquearHabilidade.id);
    if (!ph || ph.personagem_id !== pj.id) throw new ErroRegra(404, "Habilidade não encontrada neste personagem.");
    if (!e.bloquearHabilidade.ate?.trim()) throw new ErroRegra(422, "Diga o que desbloqueia a habilidade.");
    if (!sug.bloqueioHabilidade) avisos.push("Bloqueio de habilidade acima do sugerido para esta contagem de mortes.");
    await db.atualizar("personagem_habilidades", ph.id, { bloqueada: true, bloqueio_ate: e.bloquearHabilidade.ate.trim() });
    bloqueada = ph.nome ?? ph.id;
  }
  if (Object.keys(patch).length > 0) await db.atualizar("personagens", pj.id, patch);

  const resumo = { desespero: e.desespero, traco: e.traco?.nome, perdidos, habilidadeBloqueada: bloqueada };
  if (pj.dono_id) await db.inserir("eventos", { campanha_id: pj.campanha_id, tipo: "penalidades_aplicadas", visibilidade: "selecionados", visivel_para: [pj.dono_id], dados: { personagem: pj.id, ...resumo } });
  return { ...resumo, avisos, desespero_total: (patch.desespero as number | undefined) ?? Number(pj.desespero) };
}
