import { ATRIBUTOS, escalarMonstro, esquiva, mod, reducao, statusDerivados } from "./regras/index.js";
import type { Atributo, Atributos, Requisito } from "./regras/index.js";
import { slug } from "./habilidades.ts";

export const chaveDe = (prefixo: string, nome: string): string => `${prefixo}_${slug(nome)}`;
const num = (t: string): number => Number(t.replace(",", ".").replace("−", "-"));

// ---------- criaturas ----------
export type TipoDanoArma = "impacto" | "cortante" | "perfurante";

export interface HabilidadeDaCriatura {
  id: string;
  nome: string;
  termos: string[];
  tier: number;
  andar_criacao: number;
  intensidade?: number;
  recarga?: number;
}

export interface DadosCriatura {
  atributos: Atributos;
  peso_kg: number;
  defesas: { RF: number; RP: number; RM: number; cobertura: string[] };
  limite_mod_agi?: number;
  tipo_dano_arma: TipoDanoArma;
  nucleos: string[];
  nomeado: boolean;
  desespero_base: number;
  atributos_desespero: Atributo[];
  maestria: number;
  vida_bonus: number;
  mana_bonus: number;
  habilidades: HabilidadeDaCriatura[];
}

export interface FormCriatura {
  nome: string;
  atributos: Record<Atributo, string>;
  peso: string;
  RF: string;
  RP: string;
  RM: string;
  cobertura: string;
  limiteAgi: string;
  tipoDano: TipoDanoArma;
  nucleos: string;
  nomeado: boolean;
  desespero: string;
  atributosDesespero: Atributo[];
  maestria: string;
  vidaBonus: string;
  manaBonus: string;
  habilidades: HabilidadeDaCriatura[];
}

export function criaturaVazia(): FormCriatura {
  return {
    nome: "", atributos: Object.fromEntries(ATRIBUTOS.map((a) => [a, "10"])) as Record<Atributo, string>, peso: "70", RF: "0", RP: "0", RM: "0",
    cobertura: "", limiteAgi: "", tipoDano: "impacto", nucleos: "", nomeado: false, desespero: "0", atributosDesespero: [], maestria: "2",
    vidaBonus: "0", manaBonus: "0", habilidades: [],
  };
}

const lista = (t: string): string[] => t.split(",").map(slug).filter(Boolean);

/** Abre uma criatura já salva no formulário. */
export function formDeCriatura(nome: string, d: Partial<DadosCriatura>): FormCriatura {
  const v = criaturaVazia();
  return {
    ...v, nome,
    atributos: Object.fromEntries(ATRIBUTOS.map((a) => [a, String(d.atributos?.[a] ?? 10)])) as Record<Atributo, string>,
    peso: String(d.peso_kg ?? 70), RF: String(d.defesas?.RF ?? 0), RP: String(d.defesas?.RP ?? 0), RM: String(d.defesas?.RM ?? 0),
    cobertura: (d.defesas?.cobertura ?? []).join(", "), limiteAgi: d.limite_mod_agi === undefined ? "" : String(d.limite_mod_agi),
    tipoDano: d.tipo_dano_arma ?? "impacto", nucleos: (d.nucleos ?? []).join(", "), nomeado: d.nomeado ?? false,
    desespero: String(d.desespero_base ?? 0), atributosDesespero: d.atributos_desespero ?? [], maestria: String(d.maestria ?? 2),
    vidaBonus: String(d.vida_bonus ?? 0), manaBonus: String(d.mana_bonus ?? 0), habilidades: d.habilidades ?? [],
  };
}

export function montarCriatura(f: FormCriatura): { dados?: DadosCriatura; erros: string[] } {
  const erros: string[] = [];
  if (!f.nome.trim() || !slug(f.nome)) erros.push("Informe o nome da criatura.");
  const atributos = {} as Atributos;
  for (const a of ATRIBUTOS) {
    const v = num(f.atributos[a]);
    if (!Number.isInteger(v) || v < 1 || v > 99) erros.push(`${a}: use um número inteiro de 1 a 99.`);
    atributos[a] = v;
  }
  const peso = num(f.peso);
  if (!(peso >= 1 && peso <= 5000)) erros.push("Peso de 1 a 5000 kg.");
  const defesas = { RF: num(f.RF), RP: num(f.RP), RM: num(f.RM), cobertura: lista(f.cobertura).slice(0, 2) };
  if (![defesas.RF, defesas.RP, defesas.RM].every((x) => Number.isFinite(x) && x >= 0)) erros.push("As defesas (RF, RP, RM) não podem ser negativas.");
  const desespero = num(f.desespero);
  if (!(desespero >= 0 && desespero <= 100)) erros.push("Desespero base de 0 a 100.");
  if (f.atributosDesespero.length > 3) erros.push("O Desespero reforça no máximo 3 atributos.");
  const maestria = num(f.maestria);
  if (!Number.isInteger(maestria) || maestria < 0 || maestria > 20) erros.push("Maestria de 0 a 20.");
  const vidaBonus = num(f.vidaBonus);
  const manaBonus = num(f.manaBonus);
  if (!Number.isFinite(vidaBonus) || !Number.isFinite(manaBonus)) erros.push("Os bônus de vida e mana devem ser números.");
  let limite: number | undefined;
  if (f.limiteAgi.trim()) {
    limite = num(f.limiteAgi);
    if (!Number.isInteger(limite)) erros.push("O limite de AGI deve ser um número inteiro.");
  }
  if (erros.length > 0) return { erros };
  return {
    erros,
    dados: {
      atributos, peso_kg: peso, defesas, limite_mod_agi: limite, tipo_dano_arma: f.tipoDano, nucleos: lista(f.nucleos), nomeado: f.nomeado,
      desespero_base: desespero, atributos_desespero: f.atributosDesespero, maestria, vida_bonus: vidaBonus, mana_bonus: manaBonus, habilidades: f.habilidades,
    },
  };
}

/** O que a criatura vale no andar escolhido: vida, mana, esquiva e quanto cada defesa reduz. */
export function previaDaCriatura(d: DadosCriatura, andar: number) {
  const s = statusDerivados({ atributos: d.atributos, pesoKg: d.peso_kg, andar, bonusVida: d.vida_bonus, bonusMana: d.mana_bonus });
  const e = escalarMonstro({ vidaMax: s.vidaMax, manaMax: s.manaMax, atributos: d.atributos, atributosDesespero: d.atributos_desespero }, d.desespero_base);
  const pct = (r: number) => Math.round(reducao(r, andar) * 100);
  return {
    vidaMax: e.vidaMax,
    manaMax: e.manaMax,
    esquiva: esquiva(mod(e.atributos.AGI, andar), d.limite_mod_agi ?? 99),
    modAGI: mod(e.atributos.AGI, andar),
    reducoes: { fisica: pct(d.defesas.RF), perfuracao: pct(d.defesas.RP), magica: pct(d.defesas.RM * 0.5) },
    multiplicadorDePoder: e.multiplicadorPoder,
  };
}

// ---------- classes ----------
export const TIPOS_REQUISITO: Array<{ id: Requisito["tipo"]; rotulo: string }> = [
  { id: "flag", rotulo: "Fato do mundo" }, { id: "atributo", rotulo: "Atributo mínimo" }, { id: "mortes", rotulo: "Mortes" }, { id: "nivel", rotulo: "Nível" },
  { id: "classe", rotulo: "Classe atual" }, { id: "raca", rotulo: "Raça" }, { id: "nucleo", rotulo: "Núcleo" }, { id: "especializacao", rotulo: "Especialização" },
];

export function descreverRequisito(r: Requisito): string {
  switch (r.tipo) {
    case "flag": return `Fato do mundo: ${r.chave}`;
    case "atributo": return `${r.atributo} ${r.min} ou mais`;
    case "mortes": return `${r.min} morte(s) ou mais`;
    case "nivel": return `Nível ${r.min} ou mais`;
    case "classe": return `Classe ${r.chave}`;
    case "raca": return `Raça ${r.chave}`;
    case "nucleo": return `Núcleo ${r.chave}`;
    case "especializacao": return `Especialização ${r.id} em +${r.grauMin ?? 2} ou mais`;
  }
}

/** Monta um requisito a partir dos dois campos do formulário (texto/número e, quando precisa, o segundo valor). */
export function requisitoDe(tipo: Requisito["tipo"], a: string, b: string): { requisito?: Requisito; erro?: string } {
  const txt = a.trim();
  switch (tipo) {
    case "flag": case "classe": case "raca": case "nucleo":
      return txt ? { requisito: { tipo, chave: slug(txt) } as Requisito } : { erro: "Informe o nome." };
    case "mortes": case "nivel": {
      const n = num(a);
      return Number.isInteger(n) && n >= 1 ? { requisito: { tipo, min: n } } : { erro: "Informe um número inteiro a partir de 1." };
    }
    case "atributo": {
      const n = num(b);
      return ATRIBUTOS.includes(a as Atributo) && Number.isInteger(n) && n >= 1 ? { requisito: { tipo, atributo: a as Atributo, min: n } } : { erro: "Escolha o atributo e o valor mínimo." };
    }
    case "especializacao": {
      const g = b.trim() ? num(b) : 2;
      return txt && [2, 4, 6].includes(g) ? { requisito: { tipo, id: txt.startsWith("esp_") ? txt : `esp_${slug(txt)}`, grauMin: g } } : { erro: "Informe a especialização e um grau +2, +4 ou +6." };
    }
  }
}

export interface FormClasse {
  nome: string;
  descricao: string;
  termos: string[];
  requisitos: Requisito[];
  publico: boolean;
}

export function montarClasse(f: FormClasse): { dados?: { descricao: string; termos: string[]; requisitos: Requisito[] }; erros: string[] } {
  const erros: string[] = [];
  if (!f.nome.trim() || !slug(f.nome)) erros.push("Informe o nome da classe.");
  if (!f.descricao.trim()) erros.push("Descreva a classe para o jogador entender o que ela é.");
  if (erros.length > 0) return { erros };
  return { erros, dados: { descricao: f.descricao.trim(), termos: f.termos, requisitos: f.requisitos } };
}

// ---------- regras de modificador ----------
export interface FormModificador {
  nome: string;
  tipo: "buff" | "debuff" | "regra";
  efeitos: Array<{ atributo: Atributo; valor: string }>;
}

export function montarModificador(f: FormModificador): { dados?: { tipo: string; efeitos: Array<{ atributo: Atributo; valor: number }> }; erros: string[] } {
  const erros: string[] = [];
  if (!f.nome.trim() || !slug(f.nome)) erros.push("Informe o nome da regra.");
  const efeitos = f.efeitos.filter((e) => e.valor.trim() !== "").map((e) => ({ atributo: e.atributo, valor: num(e.valor) }));
  if (efeitos.length === 0) erros.push("Informe ao menos um atributo com valor.");
  if (efeitos.some((e) => !Number.isInteger(e.valor) || e.valor === 0)) erros.push("Os valores devem ser inteiros e diferentes de zero.");
  if (erros.length > 0) return { erros };
  return { erros, dados: { tipo: f.tipo, efeitos } };
}
