import { bonusEspecializacao, especializacoesAplicaveis, maestria, mod, resolverColeta } from "../regras/index.js";
import type { Raridade, Rng } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Campanha, Chamador, Item, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem, relogioAgora } from "./estado.ts";
import { exigirCapacidade } from "./inventario.ts";

const OFICIO: Record<string, string> = { vegetal: "herbalismo", mineral: "mineracao", madeira: "lenhador", animal: "caca" };

export interface EntradaColeta {
  personagemId: string;
  /** Item com local "espolio" que está ao alcance (espólio simples, moedas ou ponto de coleta). */
  itemId: string;
}

/**
 * Espólio simples (item ou moedas): recolhido sem teste. Matéria-prima (dados.coleta: plantas, minérios,
 * madeira, partes de animal): teste de SOB, e quem tem experiência no ofício (especialização em +2 ou mais)
 * colhe com maestria; os demais colhem menos e o material sai bruto.
 */
export async function coletar(db: Db, ch: Chamador, e: EntradaColeta, rng: Rng) {
  const pj = await db.obter<Personagem>("personagens", e.personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const mestre = ehMestre(ch.papel);
  if (!mestre && (pj.dono_id !== ch.usuarioId || pj.controle !== "jogador")) throw new ErroRegra(403, "Este personagem não é seu.");
  if (pj.estado !== "vivo") throw new ErroRegra(409, "Personagem em morte verdadeira.");
  const fonte = await db.obter<Item>("itens", e.itemId);
  if (!fonte || fonte.campanha_id !== pj.campanha_id || fonte.local !== "espolio") throw new ErroRegra(404, "Não há nada para recolher aqui.");
  if (!mestre && !fonte.visivel_jogadores) throw new ErroRegra(404, "Não há nada para recolher aqui.");
  const meus = await db.listar<Item>("itens", { personagem_id: pj.id });
  const agoraS = await relogioAgora(db, pj.campanha_id);

  // ----- moedas -----
  if (fonte.dados.tipo === "moedas") {
    const qtd = Number(fonte.dados.quantidade ?? 0);
    exigirCapacidade(pj, meus, qtd / 100, agoraS);
    await db.atualizar("personagens", pj.id, { moedas: pj.moedas + qtd });
    await db.excluir("itens", fonte.id);
    return { tipo: "moedas" as const, quantidade: qtd, saldo: pj.moedas + qtd };
  }

  // ----- espólio simples -----
  if (!fonte.dados.coleta) {
    exigirCapacidade(pj, meus, Number(fonte.peso_kg) * fonte.quantidade, agoraS);
    await db.atualizar("itens", fonte.id, { personagem_id: pj.id, local: "carregado", slot: null, visivel_jogadores: false });
    return { tipo: "espolio" as const, item: fonte.nome };
  }

  // ----- matéria-prima -----
  const c = fonte.dados.coleta as { material: string; categoria: string; raridade: Raridade; disponivel: number; peso_kg?: number; nome?: string };
  const campanha = await db.obter<Campanha>("campanhas", pj.campanha_id);
  const andar = pj.andar_atual ?? campanha?.andar_atual ?? 0;
  const atrs = atributosDoPersonagem(pj, meus, agoraS);
  const ctx = ["coleta", OFICIO[c.categoria] ?? c.categoria, c.categoria, c.material, c.raridade];
  const aplicaveis = especializacoesAplicaveis(pj.especializacoes ?? [], "SOB", ctx);
  const bonusEsp = bonusEspecializacao(aplicaveis, pj.nivel);
  const experiente = aplicaveis.some((x) => x.grau >= 2);
  const bonus = mod(atrs.SOB, andar) + maestria(pj.nivel) + bonusEsp;
  const r = resolverColeta(rng, { bonus, raridade: c.raridade, modReferencia: Number((campanha?.configuracao as any)?.mod_referencia ?? 0), experiente });
  if (!r.sucesso) return { tipo: "materia_prima" as const, sucesso: false, quantidade: 0, dado: r.dado, total: r.total, cd: mestre ? r.cd : undefined, experiente };

  const qtd = Math.min(r.quantidade, c.disponivel);
  const unidadeKg = c.peso_kg ?? 0.5;
  exigirCapacidade(pj, meus, unidadeKg * qtd, agoraS);
  const existente = meus.find((i) => i.local === "carregado" && i.dados.tipo === "material" && i.dados.material === c.material && i.dados.qualidade_coleta === r.qualidade);
  if (existente) await db.atualizar("itens", existente.id, { quantidade: existente.quantidade + qtd });
  else {
    await db.inserir("itens", {
      campanha_id: pj.campanha_id, personagem_id: pj.id, nome: c.nome ?? c.material, local: "carregado", slot: null, quantidade: qtd, peso_kg: unidadeKg,
      dados: { tipo: "material", material: c.material, categoria: c.categoria, raridade: c.raridade, qualidade_coleta: r.qualidade }, visivel_jogadores: false,
    });
  }
  const resta = c.disponivel - qtd;
  if (resta <= 0) await db.excluir("itens", fonte.id);
  else await db.atualizar("itens", fonte.id, { dados: { ...fonte.dados, coleta: { ...c, disponivel: resta } } });
  return { tipo: "materia_prima" as const, sucesso: true, material: c.nome ?? c.material, quantidade: qtd, qualidade: r.qualidade, critico: r.critico, dado: r.dado, total: r.total, experiente, restante: Math.max(0, resta) };
}
