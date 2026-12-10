import { compilarHabilidade, rotuloUpgrade, sugerirUpgrades } from "../regras/index.js";
import type { EntradaHabilidade, OpcaoUpgrade, Tier } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { BibliotecaItem, Chamador, Oferta, Personagem, PersonagemHabilidade } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { poolDoPersonagem } from "./pool.ts";

const exigirMestre = (ch: Chamador) => {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre libera melhorias.");
};

/** Base da habilidade (sem melhorias): a biblioteca tem prioridade; senão, os dados gravados na ficha. */
export async function baseDaHabilidade(db: Db, ph: PersonagemHabilidade): Promise<EntradaHabilidade & { nome: string }> {
  let dados: Record<string, any> = {};
  let nome = ph.nome ?? "Habilidade";
  if (ph.biblioteca_id) {
    const b = await db.obter<BibliotecaItem>("biblioteca", ph.biblioteca_id);
    if (b) { dados = b.dados; nome = (dados.nome as string) ?? b.nome; }
  }
  return {
    nome,
    termos: (dados.termos as string[]) ?? ph.termos ?? [],
    tier: (dados.tier ?? ph.tier ?? 1) as Tier,
    andarCriacao: dados.andar_criacao ?? ph.andar_criacao ?? 0,
    intensidade: dados.intensidade ?? ph.intensidade ?? undefined,
    recarga: dados.recarga ?? ph.recarga_base ?? undefined,
  };
}

export const vagasDeMelhoria = (ph: PersonagemHabilidade): number => ph.nivel - 1 - (ph.upgrades?.length ?? 0);

async function carregar(db: Db, phId: string) {
  const ph = await db.obter<PersonagemHabilidade>("personagem_habilidades", phId);
  if (!ph) throw new ErroRegra(404, "Habilidade do personagem não encontrada.");
  const pj = await db.obter<Personagem>("personagens", ph.personagem_id);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  return { ph, pj };
}

async function ofertaAberta(db: Db, personagemId: string, phId: string): Promise<Oferta | undefined> {
  const todas = await db.listar<Oferta>("ofertas", { personagem_id: personagemId, tipo: "upgrade" });
  return todas.find((o) => (o.estado === "rascunho" || o.estado === "pendente") && o.conteudo.habilidade_id === phId);
}

/** Opções que o sistema recomenda ao mestre para o próximo nível da habilidade. */
export async function recomendar(db: Db, ph: PersonagemHabilidade, pj: Personagem): Promise<{ nome: string; opcoes: OpcaoUpgrade[] }> {
  const base = await baseDaHabilidade(db, ph);
  const pool = await poolDoPersonagem(db, pj);
  const { nome, ...entrada } = base;
  return { nome, opcoes: sugerirUpgrades({ ...entrada, upgrades: ph.upgrades ?? [] }, pool) };
}

/** Chamado quando uma habilidade sobe de nível: deixa um rascunho com as recomendações para o mestre. */
export async function criarRascunhoDeMelhoria(db: Db, ph: PersonagemHabilidade) {
  if (vagasDeMelhoria(ph) <= 0) return null;
  const pj = await db.obter<Personagem>("personagens", ph.personagem_id);
  if (!pj || (await ofertaAberta(db, pj.id, ph.id))) return null;
  const { nome, opcoes } = await recomendar(db, ph, pj);
  return await db.inserir<Oferta>("ofertas", {
    campanha_id: pj.campanha_id, personagem_id: pj.id, tipo: "upgrade", estado: "rascunho",
    gatilho_narrativo: `${nome} chegou ao nível ${ph.nivel}`,
    conteudo: { habilidade_id: ph.id, nome, nivel: ph.nivel, opcoes: [], sugeridas: opcoes.map((o) => o.id) },
  });
}

export async function sugerir(db: Db, ch: Chamador, phId: string) {
  exigirMestre(ch);
  const { ph, pj } = await carregar(db, phId);
  const { nome, opcoes } = await recomendar(db, ph, pj);
  const aberta = await ofertaAberta(db, pj.id, ph.id);
  return { habilidade: nome, nivel: ph.nivel, melhoriasAplicadas: ph.upgrades ?? [], vagas: vagasDeMelhoria(ph), ofertaAberta: aberta ? { id: aberta.id, estado: aberta.estado } : null, opcoes };
}

/** O mestre escolhe, entre as recomendadas, as opções que o jogador verá. */
export async function liberar(db: Db, ch: Chamador, phId: string, opcoesEscolhidas: string[]) {
  exigirMestre(ch);
  const { ph, pj } = await carregar(db, phId);
  if (vagasDeMelhoria(ph) <= 0) throw new ErroRegra(409, "Esta habilidade não tem melhoria disponível neste nível.");
  if (opcoesEscolhidas.length < 1 || opcoesEscolhidas.length > 5) throw new ErroRegra(422, "Escolha de 1 a 5 opções.");
  const { nome, opcoes } = await recomendar(db, ph, pj);
  const porId = new Map(opcoes.map((o) => [o.id, o]));
  const finais: OpcaoUpgrade[] = [];
  for (const id of new Set(opcoesEscolhidas)) {
    const o = porId.get(id);
    if (!o) throw new ErroRegra(422, `A opção "${id}" não é recomendada pelo sistema para esta habilidade.`);
    finais.push(o);
  }
  const conteudo = { habilidade_id: ph.id, nome, nivel: ph.nivel, opcoes: finais };
  const aberta = await ofertaAberta(db, pj.id, ph.id);
  if (aberta?.estado === "pendente") throw new ErroRegra(409, "Já existe uma oferta de melhoria aguardando o jogador.");
  const gatilho = `${nome} chegou ao nível ${ph.nivel}`;
  let id: string;
  if (aberta) {
    await db.atualizar("ofertas", aberta.id, { conteudo, estado: "pendente", gatilho_narrativo: gatilho });
    id = aberta.id;
  } else {
    id = (await db.inserir<Oferta>("ofertas", { campanha_id: pj.campanha_id, personagem_id: pj.id, tipo: "upgrade", estado: "pendente", conteudo, gatilho_narrativo: gatilho })).id;
  }
  return { ofertaId: id, opcoes: finais.map((o) => ({ id: o.id, rotulo: o.rotulo })) };
}

/** O jogador escolhe uma das opções liberadas. */
export async function escolher(db: Db, ch: Chamador, ofertaId: string, opcaoId: string) {
  const oferta = await db.obter<Oferta>("ofertas", ofertaId);
  if (!oferta || oferta.tipo !== "upgrade") throw new ErroRegra(404, "Oferta de melhoria não encontrada.");
  const pj = await db.obter<Personagem>("personagens", oferta.personagem_id);
  if (!pj || pj.dono_id !== ch.usuarioId || pj.controle !== "jogador") throw new ErroRegra(403, "Esta oferta não é sua.");
  if (oferta.estado !== "pendente") throw new ErroRegra(409, "Esta oferta não está mais disponível.");
  const opcoes = (oferta.conteudo.opcoes ?? []) as OpcaoUpgrade[];
  if (!opcoes.some((o) => o.id === opcaoId)) throw new ErroRegra(422, "Opção não liberada pelo mestre.");
  const { ph } = await carregar(db, oferta.conteudo.habilidade_id as string);
  if (vagasDeMelhoria(ph) <= 0) throw new ErroRegra(409, "Não há melhoria disponível para esta habilidade.");
  const base = await baseDaHabilidade(db, ph);
  const { nome: _n, ...entrada } = base;
  const depois = compilarHabilidade({ ...entrada, upgrades: [...(ph.upgrades ?? []), opcaoId] });
  if (!depois.valida) throw new ErroRegra(422, "A melhoria não cabe mais nas regras.", depois.erros);
  await db.rpc("aplicar_upgrade", { p_oferta: oferta.id, p_habilidade: ph.id, p_upgrade: opcaoId }, "servidor");
  return {
    habilidade: base.nome, escolhida: rotuloUpgrade(opcaoId),
    agora: { dano: depois.dano, danoContinuo: depois.danoContinuo, mana: depois.mana, recarga: depois.recarga, alcanceM: depois.alcanceM },
  };
}
