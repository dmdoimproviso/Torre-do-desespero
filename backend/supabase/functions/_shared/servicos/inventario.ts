import { ARMADURAS_BASE, ARMAS_BASE, MAX_ARMAS_ADICIONAIS, PECAS_ARMADURA, pesoCarregado, situacaoDeCarga } from "../regras/index.js";
import type { SlotEquipamento } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Chamador, Combate, Item, Participante, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem, relogioAgora } from "./estado.ts";

export interface ContextoInventario {
  pj: Personagem;
  itens: Item[];
  mestre: boolean;
  agoraS?: number;
}

async function emCombate(db: Db, pj: Personagem): Promise<boolean> {
  for (const c of await db.listar<Combate>("combates", { campanha_id: pj.campanha_id, estado: "ativo" })) {
    if ((await db.listar<Participante>("combate_participantes", { combate_id: c.id, personagem_id: pj.id })).length > 0) return true;
  }
  return false;
}

export async function contextoDoInventario(db: Db, ch: Chamador, personagemId: string): Promise<ContextoInventario> {
  const pj = await db.obter<Personagem>("personagens", personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const mestre = ehMestre(ch.papel);
  if (!mestre && (pj.dono_id !== ch.usuarioId || pj.controle !== "jogador")) throw new ErroRegra(403, "Este inventário não é seu.");
  if (pj.estado !== "vivo") throw new ErroRegra(409, "Personagem em morte verdadeira.");
  if (!mestre && (await emCombate(db, pj))) throw new ErroRegra(409, "Não é possível mexer no inventário durante o combate.");
  return { pj, itens: await db.listar<Item>("itens", { personagem_id: pj.id }), mestre, agoraS: await relogioAgora(db, pj.campanha_id) };
}

/** Peso levado (equipado, mochila e moedas) contra a carga máxima (FOR efetiva × 6 kg). */
export function cargaDoPersonagem(pj: Personagem, itens: Item[], agoraS?: number) {
  const forca = atributosDoPersonagem(pj, itens, agoraS).FOR;
  return situacaoDeCarga(pesoCarregado(itens, pj.moedas), forca);
}

/** Confere se mais `adicionalKg` ainda cabe; senão, 409. */
export function exigirCapacidade(pj: Personagem, itens: Item[], adicionalKg: number, agoraS?: number) {
  const forca = atributosDoPersonagem(pj, itens, agoraS).FOR;
  const s = situacaoDeCarga(pesoCarregado(itens, pj.moedas) + adicionalKg, forca);
  if (s.excede) throw new ErroRegra(409, `Carga excedida: ${s.pesoKg} kg de ${s.maxKg} kg.`, s);
  return s;
}

const UNICOS: SlotEquipamento[] = [...PECAS_ARMADURA, "arma_principal", "escudo"];

function slotCompativel(item: Item, slot: SlotEquipamento): boolean {
  const t = item.dados.tipo;
  if (t === "armadura") return item.dados.peca === slot;
  if (t === "arma") return slot === "arma_principal" || slot === "arma_adicional";
  if (t === "escudo") return slot === "escudo";
  return false;
}

const duasMaos = (i?: Item): boolean => !!i && i.dados.tipo === "arma" && ARMAS_BASE[i.dados.categoria_arma as keyof typeof ARMAS_BASE]?.maos === 2;

export interface EntradaEquipar {
  personagemId: string;
  itemId: string;
  slot: SlotEquipamento;
}

/**
 * Equipa um item da mochila. Slots: elmo, peitoral, braçadeira, calças, botas, arma principal,
 * armas adicionais (até 2, embainhadas) e escudo. Arma de duas mãos não combina com escudo.
 */
export async function equipar(db: Db, ch: Chamador, e: EntradaEquipar) {
  const { pj, itens, agoraS } = await contextoDoInventario(db, ch, e.personagemId);
  const item = itens.find((i) => i.id === e.itemId);
  if (!item) throw new ErroRegra(404, "Item não encontrado no seu inventário.");
  if (item.local === "guardado") throw new ErroRegra(409, "Traga o item para a mochila antes de equipar.");
  if (item.local === "equipado") throw new ErroRegra(409, "O item já está equipado.");
  if (item.local !== "carregado") throw new ErroRegra(409, "Só itens da mochila podem ser equipados.");
  if (item.quantidade !== 1) throw new ErroRegra(422, "Equipe um item por vez.");
  if (!slotCompativel(item, e.slot)) throw new ErroRegra(422, "Este item não cabe nesse espaço.");

  const equipados = itens.filter((i) => i.local === "equipado");
  const noSlot = equipados.filter((i) => i.slot === e.slot);
  if (e.slot === "arma_adicional" && noSlot.length >= MAX_ARMAS_ADICIONAIS) throw new ErroRegra(409, `No máximo ${MAX_ARMAS_ADICIONAIS} armas adicionais.`);
  const principalFinal = e.slot === "arma_principal" ? item : equipados.find((i) => i.slot === "arma_principal");
  const escudoFinal = e.slot === "escudo" ? item : equipados.find((i) => i.slot === "escudo");
  if (duasMaos(principalFinal) && escudoFinal) throw new ErroRegra(409, "Arma de duas mãos não combina com escudo.");

  const avisos: string[] = [];
  const atrs = atributosDoPersonagem(pj, itens, agoraS);
  const req = item.dados.tipo === "armadura"
    ? { FOR: ARMADURAS_BASE[item.dados.categoria as keyof typeof ARMADURAS_BASE]?.reqFOR, INT: ARMADURAS_BASE[item.dados.categoria as keyof typeof ARMADURAS_BASE]?.reqINT }
    : item.dados.tipo === "arma" ? ARMAS_BASE[item.dados.categoria_arma as keyof typeof ARMAS_BASE]?.req ?? {} : {};
  for (const [k, v] of Object.entries(req)) {
    if (v !== undefined && (atrs as Record<string, number>)[k]! < (v as number)) avisos.push(`Exigência não atendida: ${k} ${v} (você tem ${(atrs as Record<string, number>)[k]}).`);
  }

  // Slot único ocupado: o item anterior volta para a mochila.
  let substituido: string | undefined;
  if (UNICOS.includes(e.slot) && noSlot[0]) {
    await db.atualizar("itens", noSlot[0].id, { local: "carregado", slot: null });
    substituido = noSlot[0].nome;
  }
  await db.atualizar("itens", item.id, { local: "equipado", slot: e.slot });
  const depois = await db.listar<Item>("itens", { personagem_id: pj.id });
  return { equipado: item.nome, slot: e.slot, substituido, avisos, carga: cargaDoPersonagem(pj, depois, agoraS) };
}

export async function desequipar(db: Db, ch: Chamador, personagemId: string, itemId: string) {
  const { pj, itens, agoraS } = await contextoDoInventario(db, ch, personagemId);
  const item = itens.find((i) => i.id === itemId);
  if (!item || item.local !== "equipado") throw new ErroRegra(404, "Item equipado não encontrado.");
  await db.atualizar("itens", item.id, { local: "carregado", slot: null });
  return { desequipado: item.nome, carga: cargaDoPersonagem(pj, await db.listar<Item>("itens", { personagem_id: pj.id }), agoraS) };
}

/** Mochila ↔ guardado. Trazer para a mochila exige que o peso caiba. */
export async function moverItem(db: Db, ch: Chamador, personagemId: string, itemId: string, local: "carregado" | "guardado") {
  const { pj, itens, agoraS } = await contextoDoInventario(db, ch, personagemId);
  const item = itens.find((i) => i.id === itemId);
  if (!item) throw new ErroRegra(404, "Item não encontrado no seu inventário.");
  if (item.local === "equipado") throw new ErroRegra(409, "Desequipe o item antes de movê-lo.");
  if (item.local === local) throw new ErroRegra(409, `O item já está em ${local}.`);
  if (local === "carregado") exigirCapacidade(pj, itens, Number(item.peso_kg) * item.quantidade, agoraS);
  await db.atualizar("itens", item.id, { local, slot: null });
  return { item: item.nome, local, carga: cargaDoPersonagem(pj, await db.listar<Item>("itens", { personagem_id: pj.id }), agoraS) };
}
