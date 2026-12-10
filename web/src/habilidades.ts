import { TERMOS, compilarHabilidade, marcasParaNivel } from "./regras/index.js";
import type { Atributo, Categoria, Especializacao, HabilidadeCompilada, Largura, Termo, Tier } from "./regras/index.js";
import { ATRIBUTOS_INFO } from "./atributos.ts";

export const NIVEL_MAXIMO = 5;

export function progressoDaHabilidade(h: { nivel: number; marcas: number }) {
  const maximo = h.nivel >= NIVEL_MAXIMO;
  const necessario = maximo ? 0 : marcasParaNivel(h.nivel);
  return { nivel: h.nivel, marcas: h.marcas, necessario, maximo, pct: maximo ? 100 : Math.min(100, Math.round((h.marcas / necessario) * 100)) };
}

/** Melhorias que o nível já pagou e ainda não foram escolhidas. */
export const vagasDeMelhoria = (h: { nivel: number; upgrades: string[] }): number => h.nivel - 1 - (h.upgrades?.length ?? 0);

export interface Previa {
  dano: number;
  danoContinuo: number;
  mana: number;
  recarga: number;
  alcanceM?: number;
}

export function previaEmTexto(p: Previa): string {
  const partes = [`dano ${p.dano}${p.danoContinuo > 0 ? ` (mais ${p.danoContinuo} contínuo)` : ""}`, `mana ${p.mana}`, `recarga ${p.recarga}`];
  if (p.alcanceM && p.alcanceM > 0) partes.push(`alcance ${Math.round(p.alcanceM * 10) / 10} m`);
  const t = partes.join(", ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------- construtor por termos ----------
export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  FORMA: "Forma", COMPOSICAO: "Composição", EFEITO: "Efeito", ESTADO: "Estado", AREA: "Área",
};
export const ORDEM_CATEGORIAS: readonly Categoria[] = ["FORMA", "COMPOSICAO", "EFEITO", "ESTADO", "AREA"];
const LIMITE: Record<Categoria, number> = { FORMA: 1, COMPOSICAO: 2, EFEITO: 2, ESTADO: 2, AREA: 1 };

export function termosPorCategoria(): Record<Categoria, Termo[]> {
  const r = { FORMA: [], COMPOSICAO: [], EFEITO: [], ESTADO: [], AREA: [] } as Record<Categoria, Termo[]>;
  for (const t of TERMOS.values()) r[t.categoria].push(t);
  return r;
}

/** Liga ou desliga um termo respeitando o limite de cada categoria (um novo termo substitui o mais antigo). */
export function alternarTermo(selecionados: string[], id: string): string[] {
  if (selecionados.includes(id)) return selecionados.filter((x) => x !== id);
  const cat = TERMOS.get(id)?.categoria;
  if (!cat) return selecionados;
  const mesma = selecionados.filter((x) => TERMOS.get(x)?.categoria === cat);
  const sobra = mesma.length >= LIMITE[cat] ? mesma.slice(0, mesma.length - LIMITE[cat] + 1) : [];
  return [...selecionados.filter((x) => !sobra.includes(x)), id];
}

const minusculo = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** Nome inicial a partir dos termos; o mestre edita. */
export function nomeSugerido(termos: string[]): string {
  const lista = termos.flatMap((id) => { const t = TERMOS.get(id); return t ? [t] : []; });
  const forma = lista.find((t) => t.categoria === "FORMA");
  if (!forma) return "";
  const comps = lista.filter((t) => t.categoria === "COMPOSICAO").map((t) => t.rotulo);
  const mods = (["EFEITO", "ESTADO", "AREA"] as const).flatMap((c) => lista.filter((t) => t.categoria === c)).map((t) => minusculo(t.rotulo));
  return `${forma.rotulo}${comps.length > 0 ? ` de ${comps.join(" e ")}` : ""}${mods.length > 0 ? ` (${mods.join(", ")})` : ""}`;
}

const ROTULO_SLOT: Record<string, string> = { acao: "Ação", reacao: "Reação", "acao+movimento": "Ação e movimento" };

/** Linhas de resumo da habilidade compilada, para a tela. */
export function resumoCompilado(c: HabilidadeCompilada): string[] {
  const linhas: string[] = [];
  if (c.slot) linhas.push(ROTULO_SLOT[c.slot] ?? c.slot);
  if (c.resultado === "dano") linhas.push(`Dano ${c.dano}${(c.danoContinuo ?? 0) > 0 ? `, mais ${c.danoContinuo} contínuo` : ""}`);
  if (c.resultado === "absorcao") linhas.push(`Absorção ${c.dano}`);
  if (c.resultado === "zona") linhas.push("Zona no terreno");
  linhas.push(`Mana ${c.mana}`, `Recarga ${c.recarga}`);
  if (c.resultado === "dano") linhas.push(`Acerto com ${c.atributoAcerto}${c.area ? ", atinge vários alvos" : ""}`);
  for (const t of c.testes ?? []) if (t.teste) linhas.push(`${TERMOS.get(t.efeito)?.rotulo ?? t.efeito}: resistido com ${t.teste}`);
  return linhas;
}

export interface EntradaConstrutor {
  nome: string;
  termos: string[];
  tier: Tier;
  andarCriacao: number;
  intensidade: number;
  recarga?: number;
}

export function compilarDoConstrutor(e: Omit<EntradaConstrutor, "nome">): HabilidadeCompilada {
  return compilarHabilidade({ termos: e.termos, tier: e.tier, andarCriacao: e.andarCriacao, intensidade: e.intensidade, recarga: e.recarga });
}

/** Linha da tabela `ofertas` que entrega a habilidade ao jogador; ele aceita ou recusa. */
export function ofertaDeHabilidade(campanhaId: string, personagemId: string, e: EntradaConstrutor, motivo: string) {
  return {
    campanha_id: campanhaId,
    personagem_id: personagemId,
    tipo: "habilidade",
    estado: "pendente",
    gatilho_narrativo: motivo.trim(),
    conteudo: { nome: e.nome.trim(), termos: e.termos, tier: e.tier, andar_criacao: e.andarCriacao, intensidade: e.intensidade, recarga: e.recarga ?? null },
  };
}

// ---------- especializações ----------
export const ROTULO_LARGURA: Record<Largura, string> = { dominio: "Domínio", especializacao: "Especialização", foco: "Foco" };
const GRAU_MAXIMO: Record<Largura, number> = { dominio: 2, especializacao: 4, foco: 6 };

export function agruparEspecializacoes(lista: Especializacao[]): Array<{ atributo: Atributo; nome: string; itens: Especializacao[] }> {
  return ATRIBUTOS_INFO
    .map((a) => ({ atributo: a.id, nome: a.nome, itens: lista.filter((e) => e.atributo === a.id) }))
    .filter((g) => g.itens.length > 0);
}

export const textoDaEspecializacao = (e: Especializacao): string => `${e.nome ?? e.id}, ${ROTULO_LARGURA[e.largura]} +${e.grau}`;

export const slug = (t: string): string => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

export interface FormEspecializacao {
  nome: string;
  largura: Largura;
  atributo: Atributo;
  grau: string;
  pai: string;
  tags: string;
}

export function montarEspecializacao(f: FormEspecializacao): { especializacao?: Especializacao; erros: string[] } {
  const erros: string[] = [];
  const id = `esp_${slug(f.nome)}`;
  const grau = Number(f.grau);
  if (!f.nome.trim() || id === "esp_") erros.push("Informe o nome da especialização.");
  if (![2, 4, 6].includes(grau)) erros.push("O grau é +2, +4 ou +6.");
  else if (grau > GRAU_MAXIMO[f.largura]) erros.push(`${ROTULO_LARGURA[f.largura]} vai até +${GRAU_MAXIMO[f.largura]}.`);
  if (f.largura !== "dominio" && !f.pai) erros.push("Escolha a especialização pai.");
  if (erros.length > 0) return { erros };
  const tags = f.tags.split(",").map(slug).filter(Boolean);
  return { erros, especializacao: { id, nome: f.nome.trim(), largura: f.largura, atributo: f.atributo, grau, pai: f.largura === "dominio" ? undefined : f.pai, tags } };
}
