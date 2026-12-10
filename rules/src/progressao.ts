import { ATRIBUTOS, type Atributo } from "./tipos.js";

// ---------- Habilidades: marcas de uso e estudo ----------
export const NIVEL_MAX_HABILIDADE = 5;
export const marcasParaNivel = (n: number): number => 10 * n;
export const marcasUsoPorCena = (usos: number): number => Math.min(3, Math.max(0, usos));
export const marcasEstudo = (modINT: number): number => 3 + Math.floor(Math.max(0, modINT) / 2);

export interface ProgressoHabilidade {
  nivel: number;
  marcas: number;
  /** Marcas de estudo já contadas no nível atual (teto de 50% do nível). */
  marcasEstudoNivel: number;
}

/** Adiciona marcas; estudo cobre no máximo 50% das marcas de cada nível e nunca sobe sozinho. */
export function adicionarMarcas(p: ProgressoHabilidade, quantidade: number, origem: "uso" | "estudo"): ProgressoHabilidade {
  let { nivel, marcas, marcasEstudoNivel } = p;
  if (nivel >= NIVEL_MAX_HABILIDADE) return { ...p };
  if (origem === "estudo") {
    const capacidade = Math.floor(0.5 * marcasParaNivel(nivel)) - marcasEstudoNivel;
    const aceito = Math.max(0, Math.min(quantidade, capacidade));
    marcas += aceito;
    marcasEstudoNivel += aceito;
  } else {
    marcas += quantidade;
  }
  while (nivel < NIVEL_MAX_HABILIDADE && marcas >= marcasParaNivel(nivel)) {
    marcas -= marcasParaNivel(nivel);
    nivel += 1;
    marcasEstudoNivel = 0;
  }
  if (nivel >= NIVEL_MAX_HABILIDADE) marcas = 0;
  return { nivel, marcas, marcasEstudoNivel };
}

// ---------- Nível, maestria e objetivos ----------
export const nivelPersonagem = (objetivosMaioresEEpicos: number): number => 1 + objetivosMaioresEEpicos;
export const maestria = (nivel: number): number => 2 + Math.floor((nivel - 1) / 4);

export const PONTOS_OBJETIVO = { menor: 1, maior: 3, epico: 5 } as const;

/** No máximo metade dos pontos (arredondada para cima) no mesmo atributo, por objetivo. */
export function validarDistribuicaoObjetivo(tipo: keyof typeof PONTOS_OBJETIVO, distribuicao: Partial<Record<Atributo, number>>): string[] {
  const total = PONTOS_OBJETIVO[tipo];
  const valores = ATRIBUTOS.map((a) => distribuicao[a] ?? 0);
  const erros: string[] = [];
  if (valores.some((v) => v < 0 || !Number.isInteger(v))) erros.push("Valores inválidos.");
  const soma = valores.reduce((a, b) => a + b, 0);
  if (soma !== total) erros.push(`Distribua exatamente ${total} ponto(s); foram ${soma}.`);
  if (Math.max(...valores) > Math.ceil(total / 2)) erros.push(`No máximo ${Math.ceil(total / 2)} ponto(s) no mesmo atributo.`);
  return erros;
}

// ---------- Especializações ----------
export type Largura = "dominio" | "especializacao" | "foco";
export const LARGURAS: Record<Largura, { grauMax: number; custoPorPasso: number; especificidade: number }> = {
  dominio: { grauMax: 2, custoPorPasso: 1, especificidade: 1 },
  especializacao: { grauMax: 4, custoPorPasso: 2, especificidade: 2 },
  foco: { grauMax: 6, custoPorPasso: 3, especificidade: 3 },
};
export const TETO_BONUS_TOTAL = 8;
export const TETO_BONUS_ITEM = 2;

export const grauMaximoPorNivel = (nivel: number): number => (nivel <= 4 ? 2 : nivel <= 9 ? 4 : 6);
/** 6 pontos na criação, +2 por nível ganho. */
export const pontosEspecializacao = (nivel: number): number => 6 + 2 * (nivel - 1);
/** Cada passo de +2 custa o valor da largura. */
export const custoEspecializacao = (largura: Largura, grau: number): number => LARGURAS[largura].custoPorPasso * (grau / 2);

export interface Especializacao {
  id: string;
  largura: Largura;
  atributo: Atributo;
  grau: number;
  pai?: string;
  nome?: string;
  /** Marcas de contexto em que vale (todas precisam estar presentes no teste). */
  tags?: string[];
}

/** Especializações do atributo cujas marcas estão todas no contexto do teste. */
export function especializacoesAplicaveis(lista: Especializacao[], atributo: Atributo, contexto: string[]): Especializacao[] {
  return lista.filter((e) => e.atributo === atributo && (e.tags ?? []).every((t) => contexto.includes(t)));
}

export function validarEspecializacoes(lista: Especializacao[], nivel: number): string[] {
  const erros: string[] = [];
  const porId = new Map(lista.map((e) => [e.id, e]));
  let gasto = 0;
  for (const e of lista) {
    if (e.grau % 2 !== 0 || e.grau < 2) erros.push(`${e.id}: grau deve ser +2, +4 ou +6.`);
    if (e.grau > LARGURAS[e.largura].grauMax) erros.push(`${e.id}: grau acima do máximo da largura.`);
    if (e.grau > grauMaximoPorNivel(nivel)) erros.push(`${e.id}: grau acima do teto do nível ${nivel}.`);
    if (e.largura !== "dominio") {
      const pai = e.pai ? porId.get(e.pai) : undefined;
      if (!pai) erros.push(`${e.id}: falta o pai.`);
      else if (pai.grau < 2 || LARGURAS[pai.largura].especificidade >= LARGURAS[e.largura].especificidade) erros.push(`${e.id}: pai inválido.`);
    }
    gasto += custoEspecializacao(e.largura, e.grau);
  }
  if (gasto > pontosEspecializacao(nivel)) erros.push(`Pontos de especialização insuficientes: ${gasto} de ${pontosEspecializacao(nivel)}.`);
  return erros;
}

/** Num teste vale só o bônus mais específico entre as especializações aplicáveis. */
export function bonusEspecializacao(aplicaveis: Especializacao[], nivel: number): number {
  if (aplicaveis.length === 0) return 0;
  const melhor = [...aplicaveis].sort((a, b) => LARGURAS[b.largura].especificidade - LARGURAS[a.largura].especificidade || b.grau - a.grau)[0]!;
  return Math.min(melhor.grau, grauMaximoPorNivel(nivel));
}

/** Especialização mais bônus de itens, com teto total de +8. */
export const bonusTotalTeste = (espec: number, itens: number): number => Math.min(TETO_BONUS_TOTAL, espec + Math.min(TETO_BONUS_ITEM, itens));
