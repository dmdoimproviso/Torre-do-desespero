import type { Atributo } from "./regras/index.js";
import { ATRIBUTOS } from "./regras/index.js";

export const sinal = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export const ROTULOS_CAMPOS: Record<string, string> = {
  nome: "Nome", idade: "Idade", altura_m: "Altura", peso_kg: "Peso", atributos: "Atributos", especializacoes: "Especializações",
  fontes: "Classe e origem", nivel: "Nível", objetivos_concluidos: "Objetivos concluídos", pontos_atributo_pendentes: "Pontos de atributo",
  pontos_especializacao: "Pontos de especialização", moedas: "Moedas", desespero: "Desespero", mortes: "Mortes", flags: "Fatos do mundo",
  tracos: "Traços", modificadores: "Modificadores", estado: "Estado", controle: "Controle", tipo: "Tipo", andar_atual: "Andar",
  atributos_confirmados: "Atributos confirmados", visibilidade_ficha: "Visibilidade da ficha", nomeado: "NPC nomeado",
  condicoes_renascimento: "Condições de renascimento",
};

const LOCAIS: Record<string, string> = { carregado: "mochila", guardado: "guardado", equipado: "equipado", espolio: "espólio", loja: "loja" };

export interface AlteracaoHistorico {
  id: number | string;
  tipo: string;
  antes: Record<string, any> | null;
  depois: Record<string, any> | null;
}

const curto = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "vazio";
  if (Array.isArray(v)) return v.length === 0 ? "nenhum" : `${v.length} ${v.length === 1 ? "item" : "itens"}`;
  if (typeof v === "object") return "alterado";
  return String(v);
};

/** Mudança entre dois conjuntos de atributos: só o que mudou. */
export function diferencaDeAtributos(antes: Record<string, number>, depois: Record<string, number>) {
  return ATRIBUTOS.filter((a) => antes[a] !== depois[a]).map((a) => ({ atributo: a as Atributo, antes: antes[a]!, depois: depois[a]! }));
}

/** Uma frase para cada alteração do histórico da ficha. */
export function resumoDaAlteracao(e: AlteracaoHistorico): string {
  if (e.tipo === "item_alterado") {
    const { antes, depois } = e;
    if (!antes && depois) return `Item recebido: ${depois.nome}`;
    if (antes && !depois) return `Item removido: ${antes.nome}`;
    const a = antes!;
    const d = depois!;
    const partes: string[] = [];
    if (d.personagem_id === null && a.personagem_id !== null) partes.push("foi para o espólio");
    else if (a.personagem_id === null && d.personagem_id !== null) partes.push("voltou para o personagem");
    else if (a.local !== d.local) partes.push(`${LOCAIS[a.local] ?? a.local} → ${LOCAIS[d.local] ?? d.local}`);
    if (a.slot !== d.slot && d.local === "equipado") partes.push(`espaço ${d.slot}`);
    if (a.quantidade !== d.quantidade) partes.push(`quantidade ${a.quantidade} → ${d.quantidade}`);
    return `Item ${d.nome}: ${partes.join(", ") || "alterado"}`;
  }
  const depois = e.depois ?? {};
  const antes = e.antes ?? {};
  return Object.keys(depois).map((k) => {
    const rotulo = ROTULOS_CAMPOS[k] ?? k;
    if (k === "atributos" && antes[k] && depois[k]) {
      const mudancas = diferencaDeAtributos(antes[k], depois[k]);
      return `${rotulo}: ${mudancas.map((m) => `${m.atributo} ${m.antes} → ${m.depois}`).join(", ") || "alterados"}`;
    }
    return `${rotulo}: ${curto(antes[k])} → ${curto(depois[k])}`;
  }).join("; ");
}

export type ModsPorAtributo = Record<string, [number, number]>;

/** "FOR +5 → 0": o modificador de cada atributo antes e depois de mudar de andar. */
export function linhasDeMods(mods: ModsPorAtributo): string[] {
  return ATRIBUTOS.filter((a) => mods[a]).map((a) => `${a} ${sinal(mods[a]![0])} → ${sinal(mods[a]![1])}`);
}

export const horasParaSegundos = (horas: string): number | undefined => {
  const n = Number(horas.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 3600) : undefined;
};

export interface FormPenalidades {
  desespero: string;
  tracoNome: string;
  tracoDescricao: string;
  tracoAtributo: Atributo | "";
  tracoValor: string;
  moedas: string;
  itens: string[];
  habilidade: string;
  habilidadeAte: string;
}

export const PENALIDADES_VAZIAS: FormPenalidades = {
  desespero: "", tracoNome: "", tracoDescricao: "", tracoAtributo: "", tracoValor: "", moedas: "", itens: [], habilidade: "", habilidadeAte: "",
};

/** Transforma o formulário no corpo que a função `penalidades` espera, ou devolve o que está errado. */
export function montarCorpoDePenalidades(f: FormPenalidades): { corpo: Record<string, unknown>; erros: string[] } {
  const corpo: Record<string, unknown> = {};
  const erros: string[] = [];
  const num = (t: string): number => Number(t.replace(",", "."));
  if (f.desespero.trim()) {
    const d = num(f.desespero);
    if (!(d > 0 && d <= 100)) erros.push("O Desespero vai de 1 a 100.");
    else corpo.desespero = d;
  }
  if (f.tracoNome.trim()) {
    const modificadores: Array<{ atributo: Atributo; valor: number }> = [];
    if (f.tracoAtributo || f.tracoValor.trim()) {
      const v = num(f.tracoValor);
      if (!f.tracoAtributo || !Number.isFinite(v) || v === 0) erros.push("Para o traço alterar um atributo, escolha o atributo e um valor diferente de zero.");
      else modificadores.push({ atributo: f.tracoAtributo, valor: v });
    }
    corpo.traco = { nome: f.tracoNome.trim(), descricao: f.tracoDescricao.trim(), modificadores };
  }
  if (f.moedas.trim()) {
    const m = num(f.moedas);
    if (!Number.isInteger(m) || m < 1) erros.push("A perda de moedas deve ser um número inteiro positivo.");
    else corpo.perda_moedas = m;
  }
  if (f.itens.length > 0) corpo.perda_itens = f.itens.map((id) => ({ id }));
  if (f.habilidade) {
    if (!f.habilidadeAte.trim()) erros.push("Diga o que desbloqueia a habilidade.");
    else corpo.bloquear_habilidade = { id: f.habilidade, ate: f.habilidadeAte.trim() };
  }
  if (Object.keys(corpo).length === 0 && erros.length === 0) erros.push("Escolha ao menos uma penalidade.");
  return { corpo, erros };
}
