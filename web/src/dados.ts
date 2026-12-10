import { ATRIBUTOS, validarFormula } from "./regras/index.js";
import type { GrupoRolado } from "./regras/index.js";
import { slug } from "./habilidades.ts";

export const VARIAVEIS_CONHECIDAS = new Set<string>([...ATRIBUTOS, ...ATRIBUTOS.map((a) => `mod${a}`), "maestria", "nivel", "andar", "esp"]);

export const EXEMPLOS: Array<{ formula: string; descricao: string }> = [
  { formula: "d20", descricao: "Um d20" },
  { formula: "2d6+3", descricao: "Dois d6 mais 3" },
  { formula: "2d20kh1", descricao: "Vantagem: dois d20, fica o maior" },
  { formula: "2d20kl1", descricao: "Desvantagem: dois d20, fica o menor" },
  { formula: "4d6kh3", descricao: "Quatro d6, fica com os três maiores" },
  { formula: "5d6>=5", descricao: "Quantos de cinco d6 tiram 5 ou mais" },
  { formula: "3d6!", descricao: "Os dados que tiram o máximo explodem e rolam de novo" },
  { formula: "11#5d4dl1", descricao: "Onze vezes: 5d4 descartando o menor (atributos iniciais)" },
  { formula: "d20+@modFOR+@maestria", descricao: "Teste de Força com a conta da ficha" },
  { formula: "d%", descricao: "Percentil, de 1 a 100" },
];

export const VARIAVEIS_AJUDA: Array<{ nome: string; descricao: string }> = [
  { nome: "@FOR … @PER", descricao: "o valor do atributo, com modificadores e itens" },
  { nome: "@modFOR … @modPER", descricao: "o modificador do atributo no seu andar" },
  { nome: "@maestria", descricao: "a sua maestria" },
  { nome: "@nivel", descricao: "o seu nível" },
  { nome: "@andar", descricao: "o seu andar" },
  { nome: "@esp", descricao: "o bônus das suas especializações que combinam com o contexto da rolagem" },
];

/** Confere a fórmula e as variáveis, sem rolar. */
export function conferirFormula(formula: string): { ok: boolean; erro?: string } {
  const v = validarFormula(formula);
  if (!v.ok) return { ok: false, erro: v.erro };
  const desconhecidas = v.variaveis.filter((x) => !VARIAVEIS_CONHECIDAS.has(x));
  return desconhecidas.length > 0 ? { ok: false, erro: `Variável desconhecida: @${desconhecidas[0]}.` } : { ok: true };
}

// ---------- pedido ao servidor ----------
export interface FormPedido {
  aba: "formula" | "teste" | "modelo";
  formula: string;
  atributo: string;
  dificuldade: string;
  modelo: string;
  rotulo: string;
  soMestre: boolean;
  mestre?: { personagemId: string; cd: string; modo: "normal" | "vantagem" | "desvantagem"; bonus: string; tags: string };
}

export function montarPedido(campanhaId: string, f: FormPedido): { corpo?: Record<string, unknown>; erros: string[] } {
  const erros: string[] = [];
  const corpo: Record<string, unknown> = { campanha_id: campanhaId, tipo: f.aba, visibilidade: f.soMestre ? "mestre" : "publico" };
  if (f.rotulo.trim()) corpo.rotulo = f.rotulo.trim();
  if (f.aba === "formula") {
    const c = conferirFormula(f.formula);
    if (!c.ok) erros.push(c.erro!);
    corpo.formula = f.formula.trim();
  } else if (f.aba === "modelo") {
    if (!f.modelo) erros.push("Escolha o modelo.");
    corpo.modelo = f.modelo;
  } else {
    if (!f.atributo) erros.push("Escolha o atributo do teste.");
    corpo.atributo = f.atributo;
    if (f.dificuldade) corpo.dificuldade = f.dificuldade;
  }
  const m = f.mestre;
  if (m) {
    if (m.personagemId) corpo.personagem_id = m.personagemId;
    if (m.cd.trim()) {
      const cd = Number(m.cd.replace(",", "."));
      if (!Number.isInteger(cd) || cd < 1) erros.push("A CD deve ser um inteiro a partir de 1.");
      else corpo.cd = cd;
    }
    if (m.modo !== "normal") corpo.modo = m.modo;
    if (m.bonus.trim()) {
      const b = Number(m.bonus.replace(",", ".").replace("−", "-"));
      if (!Number.isInteger(b)) erros.push("O bônus extra deve ser um inteiro.");
      else if (b !== 0) corpo.bonus_extra = b;
    }
    const tags = m.tags.split(",").map(slug).filter(Boolean);
    if (tags.length > 0) corpo.tags_extra = tags;
  }
  return erros.length > 0 ? { erros } : { corpo, erros };
}

export interface FormModelo {
  nome: string;
  formula: string;
  descricao: string;
  tags: string;
  publico: boolean;
}

export function montarModelo(f: FormModelo): { dados?: { formula: string; descricao: string; tags: string[] }; erros: string[] } {
  const erros: string[] = [];
  if (!f.nome.trim() || !slug(f.nome)) erros.push("Informe o nome do modelo.");
  const c = conferirFormula(f.formula);
  if (!c.ok) erros.push(c.erro!);
  if (erros.length > 0) return { erros };
  return { erros, dados: { formula: f.formula.trim(), descricao: f.descricao.trim(), tags: f.tags.split(",").map(slug).filter(Boolean) } };
}

// ---------- como a rolagem aparece na mesa ----------
export function descreverGrupo(g: GrupoRolado): string {
  const valores = g.dados.map((d) => (d.descartado ? `(${d.valor})` : `${d.valor}${d.explodiu ? "!" : ""}`)).join(", ");
  return g.sucessos !== undefined ? `${valores} → ${g.sucessos} ${g.sucessos === 1 ? "sucesso" : "sucessos"}` : `[${valores}]`;
}

const sinal = (n: number): string => (n < 0 ? `− ${Math.abs(n)}` : `+ ${n}`);

export interface EventoDeMesa {
  tipo: string;
  dados: Record<string, any>;
}

/** Uma frase por evento do feed da mesa (rolagens e chat); outros tipos não aparecem. */
export function linhaDaMesa(e: EventoDeMesa): string | null {
  const d = e.dados;
  if (e.tipo === "chat") return `${d.autor}: ${d.texto}`;
  if (e.tipo !== "rolagem") return null;
  const quem = d.autor === "Mestre" && d.personagemNome ? `Mestre (por ${d.personagemNome})` : d.autor;
  const oculta = d.oculta ? " (oculta: só o mestre vê)" : "";
  if (d.tipo === "teste") {
    const t = d.teste;
    const dado = t.modo !== "normal" ? `d20 ${t.dado} (${t.dados.join(" e ")}, ${t.modo})` : `d20 ${t.dado}`;
    const contas = (t.componentes as Array<{ nome: string; valor: number }>).map((c) => ` ${sinal(c.valor)} ${c.nome}`).join("");
    const contra = t.cd !== undefined
      ? ` contra CD ${t.cd}${d.dificuldade ? ` (${d.dificuldade})` : ""}: ${t.critico ? "sucesso crítico" : t.sucesso ? "sucesso" : "fracasso"}`
      : t.natural20 ? " (20 natural)" : "";
    return `${quem}, ${d.rotulo}: ${dado}${contas} = ${t.total}${contra}${oculta}.`;
  }
  const r = d.resultado;
  const nome = d.rotulo === d.formula ? d.formula : `${d.rotulo} (${d.formula})`;
  if (r.lista) return `${quem} rolou ${nome}: ${(r.repeticoes as Array<{ total: number }>).map((x) => x.total).join(", ")}${oculta}.`;
  const grupos = (r.repeticoes[0].grupos as GrupoRolado[]).map(descreverGrupo).join(" + ");
  return `${quem} rolou ${nome}: ${grupos ? `${grupos} = ` : ""}${r.total}${oculta}.`;
}

export const TIPOS_DA_MESA = ["rolagem", "chat"];
