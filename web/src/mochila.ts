import { atributosEfetivos, defesasConjunto, pesoCarregado, situacaoDeCarga } from "./regras/index.js";
import type { Atributos, ModificadorAtributo, PecaEquipada, SlotEquipamento } from "./regras/index.js";
import type { ItemFicha } from "./api";

export interface DefinicaoSlot {
  id: SlotEquipamento;
  nome: string;
  /** Quantos itens o espaço comporta. */
  vagas: number;
}

export const SLOTS: readonly DefinicaoSlot[] = [
  { id: "elmo", nome: "Elmo", vagas: 1 },
  { id: "peitoral", nome: "Peitoral", vagas: 1 },
  { id: "braceira", nome: "Braçadeira", vagas: 1 },
  { id: "calcas", nome: "Calças", vagas: 1 },
  { id: "botas", nome: "Botas", vagas: 1 },
  { id: "arma_principal", nome: "Arma principal", vagas: 1 },
  { id: "arma_adicional", nome: "Armas adicionais", vagas: 2 },
  { id: "escudo", nome: "Escudo", vagas: 1 },
];

/** Espaços em que o item pode ser equipado. */
export function slotsPossiveis(i: ItemFicha): SlotEquipamento[] {
  const t = i.dados.tipo;
  if (t === "armadura" && i.dados.peca) return [i.dados.peca];
  if (t === "arma") return ["arma_principal", "arma_adicional"];
  if (t === "escudo") return ["escudo"];
  return [];
}

export const ocupantes = (itens: ItemFicha[], slot: SlotEquipamento): ItemFicha[] => itens.filter((i) => i.local === "equipado" && i.slot === slot);

/** Linhas da tela: um espaço com 2 vagas vira 2 linhas. */
export function linhasDeSlots(itens: ItemFicha[]): Array<{ chave: string; slot: DefinicaoSlot; item: ItemFicha | null }> {
  return SLOTS.flatMap((s) => {
    const ocup = ocupantes(itens, s.id);
    return Array.from({ length: s.vagas }, (_, k) => ({ chave: `${s.id}:${k}`, slot: s, item: ocup[k] ?? null }));
  });
}

/** Bônus de atributo de quem está equipado. */
export function bonusDeItens(itens: ItemFicha[]): ModificadorAtributo[] {
  return itens
    .filter((i) => i.local === "equipado" && i.dados.bonus_atributos)
    .map((i) => ({
      id: `item:${i.id}`, nome: i.nome, tipo: "item" as const,
      efeitos: Object.entries(i.dados.bonus_atributos as Record<string, number>).map(([atributo, valor]) => ({ atributo: atributo as ModificadorAtributo["efeitos"][number]["atributo"], valor })),
    }));
}

export function defesaTotal(itens: ItemFicha[]) {
  const eq = itens.filter((i) => i.local === "equipado");
  const pecas: PecaEquipada[] = eq
    .filter((i) => i.dados.tipo === "armadura" && i.dados.peca)
    .map((i) => ({ peca: i.dados.peca, categoria: i.dados.categoria, rank: i.dados.rank ?? 0, cobertura: i.dados.cobertura ?? [] }));
  const escudo = eq.find((i) => i.dados.tipo === "escudo");
  const c = defesasConjunto(pecas, escudo ? { rank: escudo.dados.rank ?? 0 } : null);
  return { RF: c.defesas.RF, RP: c.defesas.RP, RM: c.defesas.RM, limiteModAGI: Number.isFinite(c.limiteModAGI) ? c.limiteModAGI : null };
}

/** Peso que o personagem leva (equipado, mochila e moedas) contra a carga máxima. */
export function cargaDe(itens: ItemFicha[], moedas: number, atributos: Atributos, modificadores: ModificadorAtributo[]) {
  const forca = atributosEfetivos(atributos, [...modificadores, ...bonusDeItens(itens)]).FOR;
  return situacaoDeCarga(pesoCarregado(itens, moedas), forca);
}
