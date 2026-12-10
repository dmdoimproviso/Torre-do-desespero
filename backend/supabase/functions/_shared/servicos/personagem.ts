import { ATRIBUTOS, modificadores as modsDeAtributos, rolarAtributosIniciais, statusDerivados } from "../regras/index.js";
import type { Atributo, Atributos, Rng } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { BibliotecaItem, Campanha, Chamador, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";

export interface Rolagem {
  id: string;
  campanha_id: string;
  usuario_id: string;
  personagem_id: string;
  valores: number[];
  dados: unknown;
  usada: boolean;
  rascunho: Record<string, number>;
}

/** Quais atributos receberam qual valor rolado: atributo → posição na lista de valores. */
export type Atribuicao = Partial<Record<Atributo, number>>;

export interface EntradaFicha {
  nome: string;
  idade?: number;
  altura_m: number;
  peso_kg: number;
  historia?: string;
  fontes?: { classe?: string; raca?: string; nucleos?: string[] };
}

async function fonteVisivel(db: Db, ch: Chamador, campanhaId: string, tipo: string, chave: string): Promise<BibliotecaItem> {
  const [item] = await db.listar<BibliotecaItem>("biblioteca", { campanha_id: campanhaId, tipo, chave });
  if (!item) throw new ErroRegra(422, `${tipo} "${chave}" não existe nesta campanha.`);
  if (!ehMestre(ch.papel) && !item.publico) {
    const lib = await db.listar("liberacoes", { biblioteca_id: item.id, usuario_id: ch.usuarioId });
    if (lib.length === 0) throw new ErroRegra(403, `${tipo} "${chave}" não está liberada para você.`);
  }
  return item;
}

/** Valores que ainda não foram atribuídos a nenhum atributo (a aba some com cada valor usado). */
export function valoresRestantes(valores: number[], atribuicao: Atribuicao): Array<{ indice: number; valor: number }> {
  const usados = new Set(Object.values(atribuicao));
  return valores.map((valor, indice) => ({ indice, valor })).filter((v) => !usados.has(v.indice));
}

function validarAtribuicao(valores: number[], atribuicao: Atribuicao, completa: boolean) {
  const entradas = Object.entries(atribuicao);
  for (const [atr, idx] of entradas) {
    if (!ATRIBUTOS.includes(atr as Atributo)) throw new ErroRegra(422, `Atributo desconhecido: ${atr}`);
    if (!Number.isInteger(idx) || (idx as number) < 0 || (idx as number) >= valores.length) throw new ErroRegra(422, `Valor inválido para ${atr}.`);
  }
  if (new Set(entradas.map(([, i]) => i)).size !== entradas.length) throw new ErroRegra(422, "Um mesmo valor foi usado em mais de um atributo.");
  if (completa && entradas.length !== ATRIBUTOS.length) throw new ErroRegra(422, "Distribua todos os valores: faltam atributos.");
}

async function carregarRolagem(db: Db, ch: Chamador, rolagemId: string): Promise<Rolagem> {
  const r = await db.obter<Rolagem>("rolagens_iniciais", rolagemId);
  if (!r || r.usuario_id !== ch.usuarioId) throw new ErroRegra(404, "Rolagem não encontrada.");
  if (r.usada) throw new ErroRegra(409, "Os atributos desta ficha já foram confirmados.");
  return r;
}

/** Etapa 1: cria a ficha (dados pessoais e fontes) e rola 11#5d4dl1 no servidor. Os atributos ficam para a etapa 2. */
export async function criarFicha(db: Db, ch: Chamador, campanhaId: string, rng: Rng, e: EntradaFicha) {
  if (ch.papel === "observador") throw new ErroRegra(403, "Observadores não criam personagens.");
  if (!e.nome?.trim()) throw new ErroRegra(422, "Informe o nome do personagem.");
  if (!(e.altura_m >= 0.5 && e.altura_m <= 3)) throw new ErroRegra(422, "Altura fora de 0,5 m a 3 m.");
  if (!(e.peso_kg >= 20 && e.peso_kg <= 500)) throw new ErroRegra(422, "Peso fora de 20 kg a 500 kg.");
  const campanha = await db.obter<Campanha>("campanhas", campanhaId);
  if (!campanha) throw new ErroRegra(404, "Campanha não encontrada.");
  const pendentes = await db.listar<Personagem>("personagens", { campanha_id: campanhaId, dono_id: ch.usuarioId, atributos_confirmados: false });
  if (pendentes.length > 0 && !ehMestre(ch.papel)) throw new ErroRegra(409, "Você já tem uma ficha com atributos por distribuir.");

  const fontes: Record<string, unknown> = {};
  const pedidos: Array<[string, string, string]> = [];
  if (e.fontes?.classe) pedidos.push(["classe", "classe", e.fontes.classe]);
  if (e.fontes?.raca) pedidos.push(["raca", "raca", e.fontes.raca]);
  for (const n of e.fontes?.nucleos ?? []) pedidos.push(["nucleos", "nucleo", n]);
  for (const [campo, tipo, chave] of pedidos) {
    await fonteVisivel(db, ch, campanhaId, tipo, chave);
    if (campo === "nucleos") fontes.nucleos = [...((fontes.nucleos as string[]) ?? []), chave];
    else fontes[campo] = chave;
  }

  const rolagens = rolarAtributosIniciais(rng);
  const r = await db.rpc<{ personagem_id: string; rolagem_id: string }>("aplicar_criacao_ficha", {
    p_campanha: campanhaId, p_usuario: ch.usuarioId,
    p_ficha: { nome: e.nome.trim(), idade: e.idade ?? null, historia: e.historia ?? "", altura_m: e.altura_m, peso_kg: e.peso_kg, fontes, andar_atual: campanha.andar_atual },
    p_valores: rolagens.map((x) => x.valor), p_dados: rolagens.map((x) => x.dados),
  }, "servidor");
  return { personagemId: r.personagem_id, rolagemId: r.rolagem_id, valores: rolagens.map((x) => x.valor), restantes: valoresRestantes(rolagens.map((x) => x.valor), {}) };
}

/** Guarda a distribuição parcial, para o jogador continuar depois. */
export async function salvarRascunho(db: Db, ch: Chamador, rolagemId: string, atribuicao: Atribuicao) {
  const r = await carregarRolagem(db, ch, rolagemId);
  validarAtribuicao(r.valores, atribuicao, false);
  await db.atualizar("rolagens_iniciais", r.id, { rascunho: atribuicao });
  return { atribuidos: atribuicao, restantes: valoresRestantes(r.valores, atribuicao) };
}

/** Etapa 2: confirma a distribuição completa. Isso trava os atributos para o jogador. */
export async function confirmarAtributos(db: Db, ch: Chamador, rolagemId: string, atribuicao: Atribuicao) {
  const r = await carregarRolagem(db, ch, rolagemId);
  validarAtribuicao(r.valores, atribuicao, true);
  const pj = await db.obter<Personagem>("personagens", r.personagem_id);
  if (!pj) throw new ErroRegra(404, "Ficha não encontrada.");

  const atributos = {} as Atributos;
  for (const a of ATRIBUTOS) atributos[a] = r.valores[atribuicao[a]!]!;
  // Bônus de raça e núcleo somam depois da distribuição.
  let bonusVida = 0;
  let bonusMana = 0;
  const f = (pj.fontes ?? {}) as { classe?: string; raca?: string; nucleos?: string[] };
  const pedidos: Array<[string, string]> = [];
  if (f.classe) pedidos.push(["classe", f.classe]);
  if (f.raca) pedidos.push(["raca", f.raca]);
  for (const n of f.nucleos ?? []) pedidos.push(["nucleo", n]);
  for (const [tipo, chave] of pedidos) {
    const [item] = await db.listar<BibliotecaItem>("biblioteca", { campanha_id: pj.campanha_id, tipo, chave });
    if (!item) continue;
    for (const [a, v] of Object.entries((item.dados.bonus_atributos ?? {}) as Record<string, number>)) {
      if (ATRIBUTOS.includes(a as Atributo)) atributos[a as Atributo] += v;
    }
    bonusVida += Number(item.dados.bonus_vida ?? 0);
    bonusMana += Number(item.dados.bonus_mana ?? 0);
  }
  const s = statusDerivados({ atributos, pesoKg: pj.peso_kg ?? 70, andar: pj.andar_atual ?? 0, bonusVida, bonusMana });
  await db.rpc("aplicar_confirmacao_atributos", { p_rolagem: r.id, p_atributos: atributos, p_vida: s.vidaMax, p_mana: s.manaMax }, "servidor");
  return { personagemId: pj.id, atributos, vidaMax: s.vidaMax, manaMax: s.manaMax, mods: s.mods };
}

/** Nova rolagem para uma ficha ainda sem atributos confirmados (só o mestre autoriza). */
export async function novaRolagem(db: Db, ch: Chamador, personagemId: string, rng: Rng) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Só o mestre autoriza uma nova rolagem.");
  const pj = await db.obter<Personagem>("personagens", personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  if (pj.atributos_confirmados) throw new ErroRegra(409, "Os atributos desta ficha já foram confirmados.");
  const [r] = await db.listar<Rolagem>("rolagens_iniciais", { personagem_id: pj.id, usada: false });
  if (!r) throw new ErroRegra(404, "Rolagem não encontrada.");
  const rolagens = rolarAtributosIniciais(rng);
  await db.atualizar("rolagens_iniciais", r.id, { valores: rolagens.map((x) => x.valor), dados: rolagens.map((x) => x.dados), rascunho: {} });
  return { rolagemId: r.id, valores: rolagens.map((x) => x.valor) };
}

/** O mestre envia pontos de atributo; o jogador os distribui como quiser. */
export async function concederPontos(db: Db, ch: Chamador, personagemId: string, pontos: number) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre concede pontos de atributo.");
  if (!Number.isInteger(pontos) || pontos < 1 || pontos > 100) throw new ErroRegra(422, "Informe de 1 a 100 pontos.");
  const pj = await db.obter<Personagem>("personagens", personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  if (!pj.atributos_confirmados) throw new ErroRegra(409, "A ficha ainda não confirmou os atributos iniciais.");
  const total = (pj.pontos_atributo_pendentes ?? 0) + pontos;
  await db.atualizar("personagens", pj.id, { pontos_atributo_pendentes: total });
  if (pj.dono_id) {
    await db.inserir("eventos", { campanha_id: pj.campanha_id, tipo: "pontos_concedidos", visibilidade: "selecionados", visivel_para: [pj.dono_id], dados: { personagem: pj.id, pontos, disponiveis: total } });
  }
  return { disponiveis: total };
}

/** O jogador gasta os pontos recebidos: o botão ao lado de cada atributo soma ao valor base. */
export async function gastarPontos(db: Db, ch: Chamador, personagemId: string, distribuicao: Partial<Record<Atributo, number>>) {
  const pj = await db.obter<Personagem>("personagens", personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  if (!ehMestre(ch.papel) && (pj.dono_id !== ch.usuarioId || pj.controle !== "jogador")) throw new ErroRegra(403, "Esta ficha não é sua.");
  if (!pj.atributos_confirmados) throw new ErroRegra(409, "Confirme os atributos iniciais primeiro.");
  const entradas = Object.entries(distribuicao);
  let soma = 0;
  for (const [a, v] of entradas) {
    if (!ATRIBUTOS.includes(a as Atributo)) throw new ErroRegra(422, `Atributo desconhecido: ${a}`);
    if (!Number.isInteger(v) || (v as number) < 0) throw new ErroRegra(422, "Os pontos devem ser inteiros e positivos.");
    soma += v as number;
  }
  if (soma < 1) throw new ErroRegra(422, "Distribua ao menos 1 ponto.");
  if (soma > (pj.pontos_atributo_pendentes ?? 0)) throw new ErroRegra(409, `Você tem ${pj.pontos_atributo_pendentes ?? 0} ponto(s) disponível(is).`);
  const atributos = { ...pj.atributos };
  for (const [a, v] of entradas) atributos[a as Atributo] += v as number;
  const restantes = pj.pontos_atributo_pendentes - soma;
  await db.atualizar("personagens", pj.id, { atributos, pontos_atributo_pendentes: restantes });
  return { atributos, pontosRestantes: restantes, mods: modsDeAtributos(atributos, pj.andar_atual ?? 0) };
}
