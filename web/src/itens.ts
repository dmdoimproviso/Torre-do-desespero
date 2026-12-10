import { ARMAS_BASE, PRECO_BASE_ITEM, RARIDADES, RARIDADE_MATERIAL, calcularArma, defesasConjunto, precoItem, precoVenda } from "./regras/index.js";
import type { Atributo, CategoriaArma, CategoriaArmadura, ItemPreco, PecaArmadura, Qualidade, Raridade } from "./regras/index.js";
import { ATRIBUTOS } from "./regras/index.js";
import { slug } from "./habilidades.ts";

const num = (t: string): number => Number(t.replace(",", ".").replace("−", "-"));
const lista = (t: string): string[] => t.split(",").map(slug).filter(Boolean);

export const ROTULO_RARIDADE: Record<Raridade, string> = { comum: "Comum", incomum: "Incomum", rara: "Rara", epica: "Épica", lendaria: "Lendária" };
export const ROTULO_PECA: Record<PecaArmadura, string> = { elmo: "Elmo", peitoral: "Peitoral", braceira: "Braçadeira", calcas: "Calças", botas: "Botas" };
export const ROTULO_CATEGORIA_ARMA: Record<string, string> = {
  leve: "Leve", media: "Média", pesada: "Pesada", haste: "Haste", arremesso: "Arremesso", arco_curto: "Arco curto", arco_longo: "Arco longo",
  besta_pesada: "Besta pesada", foco_magico: "Foco mágico",
};
export const CATEGORIAS_ARMA = Object.keys(ROTULO_CATEGORIA_ARMA) as CategoriaArma[];
export const CATEGORIAS_ARMADURA: CategoriaArmadura[] = ["leve", "media", "pesada", "magica"];

// ---------- itens ----------
export type TipoItem = "arma" | "armadura" | "escudo" | "consumivel" | "generico";
export const ROTULO_TIPO_ITEM: Record<TipoItem, string> = { arma: "Arma", armadura: "Peça de armadura", escudo: "Escudo", consumivel: "Consumível (poção, elixir)", generico: "Outro item" };

export interface FormItem {
  nome: string;
  tipo: TipoItem;
  descricao: string;
  pesoKg: string;
  raridade: Raridade;
  rank: string;
  categoriaArma: CategoriaArma;
  tipoDano: "impacto" | "cortante" | "perfurante";
  qualidade: Qualidade;
  peca: PecaArmadura;
  categoriaArmadura: CategoriaArmadura;
  cobertura: string;
  /** "auto" deduz pelo tipo; "nenhum" deixa o item sem preço (não se compra nem se vende). */
  precoBase: ItemPreco | "auto" | "nenhum";
  bonus: Array<{ atributo: Atributo | ""; valor: string }>;
}

export function itemVazio(): FormItem {
  return {
    nome: "", tipo: "arma", descricao: "", pesoKg: "1", raridade: "comum", rank: "0", categoriaArma: "media", tipoDano: "cortante", qualidade: "comum",
    peca: "peitoral", categoriaArmadura: "leve", cobertura: "", precoBase: "auto", bonus: [{ atributo: "", valor: "" }, { atributo: "", valor: "" }],
  };
}

const PRECO_DA_ARMA: Record<string, ItemPreco> = {
  desarmado: "arma_leve", leve: "arma_leve", media: "arma_media", pesada: "arma_pesada", haste: "arma_media", arremesso: "arma_leve",
  arco_curto: "arco", arco_longo: "arco", besta_pesada: "arco", foco_magico: "foco_magico",
};
const PRECO_DA_ARMADURA: Record<CategoriaArmadura, ItemPreco> = { leve: "armadura_leve", media: "armadura_media", pesada: "armadura_pesada", magica: "armadura_magica" };

export function categoriaPrecoAuto(f: Pick<FormItem, "tipo" | "categoriaArma" | "categoriaArmadura">): ItemPreco | undefined {
  if (f.tipo === "arma") return PRECO_DA_ARMA[f.categoriaArma];
  if (f.tipo === "armadura") return PRECO_DA_ARMADURA[f.categoriaArmadura];
  if (f.tipo === "escudo") return "armadura_leve";
  if (f.tipo === "consumivel") return "pocao_comum";
  return undefined;
}

export interface DadosItem {
  tipo: TipoItem;
  descricao: string;
  peso_kg: number;
  raridade: Raridade;
  rank: number;
  categoria_preco?: ItemPreco;
  bonus_atributos?: Partial<Record<Atributo, number>>;
  // arma
  categoria_arma?: CategoriaArma;
  tipo_dano?: "impacto" | "cortante" | "perfurante";
  qualidade?: Qualidade;
  nivel?: number;
  melhorias?: unknown[];
  // armadura
  peca?: PecaArmadura;
  categoria?: CategoriaArmadura;
  cobertura?: string[];
}

export function montarItem(f: FormItem): { dados?: DadosItem; erros: string[] } {
  const erros: string[] = [];
  if (!f.nome.trim() || !slug(f.nome)) erros.push("Informe o nome do item.");
  const peso = num(f.pesoKg);
  if (!(peso >= 0 && peso <= 500)) erros.push("Peso de 0 a 500 kg.");
  const rank = num(f.rank);
  if (!Number.isInteger(rank) || rank < 0 || rank > 20) erros.push("O rank (andar de forja) vai de 0 a 20.");
  const bonus: Partial<Record<Atributo, number>> = {};
  for (const b of f.bonus) {
    if (!b.atributo && !b.valor.trim()) continue;
    const v = num(b.valor);
    if (!b.atributo || !ATRIBUTOS.includes(b.atributo) || !Number.isInteger(v) || v === 0) erros.push("Cada bônus precisa de um atributo e de um valor inteiro diferente de zero.");
    else bonus[b.atributo] = (bonus[b.atributo] ?? 0) + v;
  }
  if (erros.length > 0) return { erros };
  const dados: DadosItem = { tipo: f.tipo, descricao: f.descricao.trim(), peso_kg: peso, raridade: f.raridade, rank };
  const preco = f.precoBase === "auto" ? categoriaPrecoAuto(f) : f.precoBase === "nenhum" ? undefined : f.precoBase;
  if (preco) dados.categoria_preco = preco;
  if (Object.keys(bonus).length > 0) dados.bonus_atributos = bonus;
  if (f.tipo === "arma") Object.assign(dados, { categoria_arma: f.categoriaArma, tipo_dano: f.tipoDano, qualidade: f.qualidade, nivel: 1, melhorias: [] });
  if (f.tipo === "armadura") Object.assign(dados, { peca: f.peca, categoria: f.categoriaArmadura, cobertura: lista(f.cobertura).slice(0, 2) });
  return { erros, dados };
}

export function formDeItem(nome: string, d: Partial<DadosItem>): FormItem {
  const v = itemVazio();
  const bonus = Object.entries(d.bonus_atributos ?? {}).map(([atributo, valor]) => ({ atributo: atributo as Atributo, valor: String(valor) }));
  const f: FormItem = {
    ...v, nome, tipo: d.tipo ?? "generico", descricao: d.descricao ?? "", pesoKg: String(d.peso_kg ?? 1), raridade: d.raridade ?? "comum", rank: String(d.rank ?? 0),
    categoriaArma: d.categoria_arma ?? v.categoriaArma, tipoDano: d.tipo_dano ?? v.tipoDano, qualidade: d.qualidade ?? "comum", peca: d.peca ?? v.peca,
    categoriaArmadura: d.categoria ?? v.categoriaArmadura, cobertura: (d.cobertura ?? []).join(", "),
    bonus: [...bonus, ...v.bonus].slice(0, Math.max(2, bonus.length)),
    precoBase: "auto",
  };
  const auto = categoriaPrecoAuto(f);
  f.precoBase = d.categoria_preco === undefined ? (auto ? "nenhum" : "auto") : d.categoria_preco === auto ? "auto" : d.categoria_preco;
  return f;
}

/** Preço de compra do item numa loja do andar dado. */
export const precoDoItem = (d: Partial<DadosItem>, andarDaLoja: number): number | undefined =>
  d.categoria_preco ? precoItem(d.categoria_preco, d.raridade ?? "comum", d.rank ?? andarDaLoja) : undefined;

export const precoDeVenda = (d: Partial<DadosItem>): number | undefined =>
  d.categoria_preco ? precoVenda(precoItem(d.categoria_preco, d.raridade ?? "comum", d.rank ?? 0)) : undefined;

/** Uma linha para a lista da biblioteca. */
export function resumoDoItem(d: Partial<DadosItem>): string {
  const partes: string[] = [];
  if (d.tipo === "arma" && d.categoria_arma) {
    const c = calcularArma({ categoria: d.categoria_arma, rank: d.rank ?? 0, qualidade: d.qualidade ?? "comum", nivel: 1, melhorias: [] });
    partes.push(`Arma ${ROTULO_CATEGORIA_ARMA[d.categoria_arma]?.toLowerCase() ?? d.categoria_arma}, ${c.dado}, dano médio ${Math.round(c.danoMedio * 10) / 10}`);
    if (ARMAS_BASE[d.categoria_arma].maos === 2) partes.push("duas mãos");
  } else if (d.tipo === "armadura" && d.peca && d.categoria) {
    const { defesas } = defesasConjunto([{ peca: d.peca, categoria: d.categoria, rank: d.rank ?? 0 }]);
    partes.push(`${ROTULO_PECA[d.peca]} ${d.categoria}, defesa ${Math.round(defesas.RF * 10) / 10}/${Math.round(defesas.RP * 10) / 10}/${Math.round(defesas.RM * 10) / 10}`);
  } else if (d.tipo === "escudo") partes.push("Escudo, +3 de defesa física e de perfuração (rank 0)");
  else if (d.tipo) partes.push(ROTULO_TIPO_ITEM[d.tipo].split(" (")[0]!);
  if (d.bonus_atributos) partes.push(Object.entries(d.bonus_atributos).map(([a, v]) => `${a} ${v! > 0 ? "+" : "−"}${Math.abs(v!)}`).join(", "));
  partes.push(`${ROTULO_RARIDADE[d.raridade ?? "comum"]}, ${d.peso_kg ?? 0} kg`);
  return partes.join(". ");
}

// ---------- materiais ----------
export type CategoriaMaterial = "mineral" | "vegetal" | "madeira" | "animal" | "monstro";
export const ROTULO_CATEGORIA_MATERIAL: Record<CategoriaMaterial, string> = { mineral: "Mineral", vegetal: "Vegetal", madeira: "Madeira", animal: "Parte de animal", monstro: "Parte de monstro" };
export const OFICIO_DA_CATEGORIA: Record<CategoriaMaterial, string> = { mineral: "mineracao", vegetal: "herbalismo", madeira: "lenhador", animal: "caca", monstro: "caca" };

export interface FormMaterial {
  nome: string;
  categoria: CategoriaMaterial;
  raridade: Raridade;
  andar: string;
  pesoKg: string;
  biomas: string;
  tags: string;
  descricao: string;
}

export const materialVazio = (): FormMaterial => ({ nome: "", categoria: "vegetal", raridade: "comum", andar: "0", pesoKg: "0.5", biomas: "", tags: "", descricao: "" });

export function montarMaterial(f: FormMaterial) {
  const erros: string[] = [];
  if (!f.nome.trim() || !slug(f.nome)) erros.push("Informe o nome do material.");
  const andar = num(f.andar);
  if (!Number.isInteger(andar) || andar < 0 || andar > 99) erros.push("Andar de 0 a 99.");
  const peso = num(f.pesoKg);
  if (!(peso > 0 && peso <= 100)) erros.push("Peso por unidade de 0,01 a 100 kg.");
  if (erros.length > 0) return { erros, dados: undefined };
  return {
    erros,
    dados: {
      categoria: f.categoria, raridade: f.raridade, andar, peso_kg: peso, biomas: lista(f.biomas), tags: lista(f.tags), descricao: f.descricao.trim(),
      pontos_propriedade: RARIDADE_MATERIAL[f.raridade].pontosPropriedade,
    },
  };
}

export function formDeMaterial(nome: string, d: Record<string, any>): FormMaterial {
  return { nome, categoria: d.categoria ?? "vegetal", raridade: d.raridade ?? "comum", andar: String(d.andar ?? 0), pesoKg: String(d.peso_kg ?? 0.5), biomas: (d.biomas ?? []).join(", "), tags: (d.tags ?? []).join(", "), descricao: d.descricao ?? "" };
}

/** Linha de `itens` que põe um ponto de coleta no local, visível aos jogadores. */
export function pontoDeColeta(campanhaId: string, chave: string, nome: string, d: Record<string, any>, disponivel: number) {
  return {
    campanha_id: campanhaId, personagem_id: null, nome: `Ponto de coleta: ${nome}`, local: "espolio", slot: null, quantidade: 1, peso_kg: 0, visivel_jogadores: true,
    dados: { coleta: { material: chave, nome, categoria: d.categoria, raridade: d.raridade, disponivel, peso_kg: d.peso_kg ?? 0.5 } },
  };
}

// ---------- lojas ----------
export interface FormLoja {
  nome: string;
  andar: string;
  raridadeMax: Raridade;
  renovacao: string;
  publico: boolean;
  estoque: Array<{ ref: string; nome: string; qtd: string; preco: string }>;
}

export const lojaVazia = (): FormLoja => ({ nome: "", andar: "0", raridadeMax: "rara", renovacao: "7", publico: true, estoque: [] });

export interface EntradaEstoque {
  ref: string;
  nome: string;
  qtd: number | null;
  preco?: number;
  preco_exibido?: number;
}

/** `itens` traz os dados de cada item pela chave, para guardar nome e preço de exibição no estoque. */
export function montarLoja(f: FormLoja, itens: Record<string, Partial<DadosItem>>) {
  const erros: string[] = [];
  if (!f.nome.trim() || !slug(f.nome)) erros.push("Informe o nome da loja.");
  const andar = num(f.andar);
  if (!Number.isInteger(andar) || andar < 0) erros.push("Andar inválido.");
  const dias = num(f.renovacao);
  if (!Number.isInteger(dias) || dias < 1) erros.push("A renovação do estoque é de 1 dia ou mais.");
  const estoque: EntradaEstoque[] = [];
  for (const e of f.estoque) {
    const qtd = e.qtd.trim() === "" ? null : num(e.qtd);
    if (qtd !== null && (!Number.isInteger(qtd) || qtd < 0)) { erros.push(`${e.nome}: a quantidade deve ser um inteiro (ou vazio para ilimitado).`); continue; }
    const preco = e.preco.trim() === "" ? undefined : num(e.preco);
    if (preco !== undefined && (!Number.isInteger(preco) || preco < 1)) { erros.push(`${e.nome}: o preço fixo deve ser um inteiro a partir de 1.`); continue; }
    const dadosItem = itens[e.ref] ?? {};
    const exibido = preco ?? precoDoItem(dadosItem, Number.isInteger(andar) ? andar : 0);
    if (exibido === undefined) { erros.push(`${e.nome}: o item não tem preço. Defina um preço fixo ou o preço base no item.`); continue; }
    estoque.push({ ref: e.ref, nome: e.nome, qtd, preco, preco_exibido: exibido });
  }
  if (erros.length > 0) return { erros, dados: undefined };
  return { erros, dados: { andar, raridade_max: f.raridadeMax, renovacao_dias: dias, estoque } };
}

export function formDeLoja(nome: string, publico: boolean, d: Record<string, any>): FormLoja {
  return {
    nome, andar: String(d.andar ?? 0), raridadeMax: d.raridade_max ?? "rara", renovacao: String(d.renovacao_dias ?? 7), publico,
    estoque: ((d.estoque ?? []) as EntradaEstoque[]).map((e) => ({ ref: e.ref, nome: e.nome, qtd: e.qtd === null || e.qtd === undefined ? "" : String(e.qtd), preco: e.preco === undefined ? "" : String(e.preco) })),
  };
}

export const RARIDADES_LISTA = RARIDADES;
export const CATEGORIAS_DE_PRECO = Object.keys(PRECO_BASE_ITEM) as ItemPreco[];

// ---------- coleta e compra: textos para o jogador ----------
export interface RespostaColeta {
  tipo: "moedas" | "espolio" | "materia_prima";
  quantidade?: number;
  item?: string;
  sucesso?: boolean;
  material?: string;
  qualidade?: "maestria" | "bruta";
  critico?: boolean;
  restante?: number;
  experiente?: boolean;
}

export function textoDaColeta(r: RespostaColeta): string {
  if (r.tipo === "moedas") return `Você pegou ${r.quantidade} moedas.`;
  if (r.tipo === "espolio") return `Você pegou ${r.item}.`;
  if (!r.sucesso) return `Você não conseguiu colher desta vez.${r.experiente ? "" : " Sem experiência no ofício, a colheita rende menos e o material sai bruto."}`;
  const fim = (r.restante ?? 0) > 0 ? `Restam ${r.restante} no ponto.` : "O ponto se esgotou.";
  return `Você colheu ${r.quantidade} de ${r.material} (${r.qualidade === "maestria" ? "com maestria" : "bruto"}${r.critico ? ", acerto crítico" : ""}). ${fim}`;
}

export interface RespostaLoja {
  acao: "comprar" | "vender";
  item: string;
  preco?: number;
  precoBase?: number;
  valor?: number;
  saldo: number;
  negociacao?: { sucesso: boolean };
}

export function textoDaLoja(r: RespostaLoja): string {
  const neg = r.negociacao ? (r.negociacao.sucesso ? " A negociação deu certo." : " A negociação não deu certo.") : "";
  return r.acao === "comprar"
    ? `Você comprou ${r.item} por ${r.preco} moedas (preço base ${r.precoBase}). Saldo: ${r.saldo}.${neg}`
    : `Você vendeu ${r.item} por ${r.valor} moedas. Saldo: ${r.saldo}.${neg}`;
}
