import type { Tier } from "./tipos.js";
import { escalaAndar } from "./core.js";
import { CONFLITOS, TERMOS, type Area, type Categoria, type Composicao, type Efeito, type Estado, type Forma } from "./termos.js";

import { FATOR_REACAO, RECARGA_PADRAO, TETO_CREDITO_LIMITACAO, TETO_TIER, TRAVA_DANO, manaMinima, recargaMinima } from "./constantes.js";
import { aplicarUpgrades, rotuloUpgrade } from "./upgrades.js";
import type { UpgradeId } from "./upgrades.js";

export { FATOR_REACAO, RECARGA_PADRAO, TETO_CREDITO_LIMITACAO, TETO_TIER, TRAVA_DANO, manaMinima, recargaMinima };

export interface EntradaHabilidade {
  termos: string[];
  tier: Tier;
  andarCriacao?: number;
  /** 0,5 a 1 (padrão 1). */
  intensidade?: number;
  recarga?: number;
  /** Melhorias já escolhidas (ver upgrades.ts). */
  upgrades?: UpgradeId[];
  /** Termos que o personagem pode usar (pool da ficha). Sem pool, qualquer termo vale. */
  pool?: ReadonlySet<string>;
}

export interface TipoDanoParte {
  tipo: string;
  fracao: number;
}

export interface HabilidadeCompilada {
  valida: boolean;
  erros: string[];
  tier?: Tier;
  slot?: "acao" | "reacao" | "acao+movimento";
  papeis?: string[];
  papel?: string;
  complexidade?: number;
  assinatura?: string;
  atributoAcerto?: "MAN" | "INT";
  resultado?: "dano" | "absorcao" | "zona";
  /** Atinge vários alvos (fator de área acima de 1): uma rolagem contra a Esquiva de cada alvo. */
  area?: boolean;
  poder?: number;
  /** Dano por alvo (ou absorção) no andar 0, sem arredondar. */
  danoBase?: number;
  /** Dano final no andar de criação, arredondado. */
  dano?: number;
  danoContinuo?: number;
  tiposDano?: TipoDanoParte[];
  penetracao?: number;
  mana?: number;
  recarga?: number;
  manutencaoMana?: number;
  preparoTurnos?: number;
  danoPorMana?: number;
  danoPorTurno?: number;
  vidaMuralha?: number;
  testes?: Array<{ efeito: string; teste: "RES" | "VON" | null }>;
  /** Marcas de contexto para especializações (ex.: arma, fogo, marcial). */
  tags?: string[];
  alcanceM?: number;
  duracaoExtra?: number;
  efeitosExtras?: string[];
  areaExtra?: string;
  recargaMinima?: number;
  manaMinima?: number;
  upgradesAplicados?: string[];
}

/** Marcas de contexto da habilidade, usadas para achar a especialização que vale no teste. */
export function tagsDeHabilidade(ids: string[]): string[] {
  const tags = new Set<string>(["habilidade"]);
  for (const id of ids) {
    const t = TERMOS.get(id);
    if (!t) continue;
    tags.add(id.slice(4));
    if (t.categoria === "COMPOSICAO") tags.add("magia");
    if (t.categoria === "FORMA") tags.add((t as Forma).marcial ? "marcial" : "magia");
  }
  return [...tags];
}

function fatorAlcance(forma: Forma): number {
  if (forma.self) return 1;
  if (forma.alcanceM <= 3) return 0.9;
  if (forma.alcanceM <= 9) return 1.0;
  if (forma.alcanceM <= 18) return 1.1;
  return 1.2;
}

/** Valida a composição de termos (quantidades, tier, conflitos, pool). */
export function validarTermos(ids: string[], tier: Tier, pool?: ReadonlySet<string>): string[] {
  const erros: string[] = [];
  const termos = ids.map((id) => ({ id, t: TERMOS.get(id) }));
  for (const x of termos) if (!x.t) erros.push(`Termo desconhecido: ${x.id}`);
  const validos = termos.flatMap((x) => (x.t ? [x.t] : []));
  const por = (cat: Categoria) => validos.filter((t) => t.categoria === cat);

  if (por("FORMA").length === 0) erros.push("Falta a FORMA.");
  if (por("FORMA").length > 1) erros.push("Mais de uma FORMA (forma híbrida ainda não é suportada).");
  if (por("COMPOSICAO").length > 2) erros.push("No máximo 2 COMPOSIÇÕES.");
  if (por("EFEITO").length > 2) erros.push("No máximo 2 EFEITOS.");
  if (por("ESTADO").length > 2) erros.push("No máximo 2 ESTADOS.");
  if (por("AREA").length > 1) erros.push("No máximo 1 ÁREA.");
  const extras = validos.length - por("FORMA").length;
  if (extras > tier + 1) erros.push(`Complexidade: T${tier} aceita até ${tier + 1} termos além da FORMA.`);
  for (const ef of por("EFEITO") as Efeito[]) if (ef.tierMin > tier) erros.push(`${ef.rotulo} exige tier ${ef.tierMin} ou mais.`);
  for (const [x, y] of CONFLITOS) if (ids.includes(x) && ids.includes(y)) erros.push(`Conflito: ${x} com ${y}.`);
  if (pool) for (const id of ids) if (!pool.has(id)) erros.push(`Termo fora do pool da ficha: ${id}`);
  return erros;
}

/** Compila termos em poder, dano, mana e recarga (fórmulas da seção 8.18). */
export function compilarHabilidade(entrada: EntradaHabilidade): HabilidadeCompilada {
  const { tier } = entrada;
  const erros = validarTermos(entrada.termos, tier, entrada.pool);
  const termos = entrada.termos.flatMap((id) => {
    const t = TERMOS.get(id);
    return t ? [t] : [];
  });
  const formas = termos.filter((t): t is Forma => t.categoria === "FORMA");
  if (formas.length !== 1) return { valida: false, erros };
  const forma = formas[0]!;
  const comps = termos.filter((t): t is Composicao => t.categoria === "COMPOSICAO");
  const efeitos = termos.filter((t): t is Efeito => t.categoria === "EFEITO");
  const estados = termos.filter((t): t is Estado => t.categoria === "ESTADO");
  const areas = termos.filter((t): t is Area => t.categoria === "AREA");

  const reacao = forma.slot === "reacao";
  const intensidade = Math.min(1, Math.max(0.5, entrada.intensidade ?? 1));
  const tetoTier = TETO_TIER[tier] * (reacao ? FATOR_REACAO : 1);
  const B0 = tetoTier * intensidade;

  const fArea = Math.max(forma.fArea, ...areas.map((x) => x.fArea));
  const consomeMovimento = areas.some((x) => x.consomeMovimento);
  const fSlot = consomeMovimento ? 0.8 : 1;
  const fEstado = estados.reduce((p, x) => p * (x.F ?? 1), 1);
  const L = Math.min(TETO_CREDITO_LIMITACAO, estados.reduce((s, x) => s + (x.L ?? 0), 0));
  const somaP = efeitos.reduce((s, x) => s + (x.P ?? 0), 0);
  const somaC = efeitos.reduce((s, x) => s + (x.C ?? 0), 0);
  const denominador = fArea * fatorAlcance(forma) * fSlot * fEstado * (1 - L);

  const danoBase = (B0 / denominador - somaC) / (1 + somaP);
  if (danoBase < 0) erros.push("Os custos fixos dos efeitos excedem o orçamento do tier.");
  if (danoBase > TRAVA_DANO * tetoTier) erros.push("Dano acima da trava de 1,5 × teto do tier.");

  const poder = (danoBase * (1 + somaP) + somaC) * denominador;
  const S = escalaAndar(entrada.andarCriacao ?? 0);

  let recarga = entrada.recarga ?? RECARGA_PADRAO[tier];
  recarga = Math.max(0, recarga + estados.reduce((s, x) => s + (x.recargaDelta ?? 0), 0));
  const manaMult = estados.reduce((p, x) => p * (x.manaMult ?? 1), 1);
  const custoBase = 0.5 * poder;
  const manaExato = custoBase * (1 - 0.1 * Math.min(recarga, 3)) * manaMult;
  let mana = Math.max(Math.ceil(0.4 * custoBase), Math.ceil(manaExato));
  if (recarga < recargaMinima(poder)) erros.push(`Recarga abaixo do mínimo (${recargaMinima(poder)}) para a força desta habilidade.`);
  const manutencao = estados.find((x) => x.manutencao)?.manutencao;
  const preparo = estados.reduce((s, x) => s + (x.preparoTurnos ?? 0), 0);

  // Tipos de dano
  const comp = comps[0];
  let tiposDano: TipoDanoParte[] = [];
  if (forma.resultado === "dano") {
    const fisico = forma.tipoFisico === "arma" ? "arma" : (forma.tipoFisico ?? undefined);
    if (comp && forma.marcial) tiposDano = [{ tipo: fisico ?? "arma", fracao: 0.5 }, { tipo: comp.tipoDano, fracao: 0.5 }];
    else if (comp) tiposDano = [{ tipo: comp.tipoDano, fracao: 1 }];
    else tiposDano = [{ tipo: fisico ?? "arma", fracao: 1 }];
  }

  // Classificação
  const papeis = new Set<string>();
  if (forma.resultado === "dano") papeis.add("dano");
  if (forma.resultado === "absorcao") papeis.add("defesa");
  if (forma.resultado === "zona") papeis.add("utilidade");
  for (const x of efeitos) if (x.papel === "controle" || x.papel === "suporte") papeis.add(x.papel);
  if (consomeMovimento) papeis.add("mobilidade");
  const papeisLista = [...papeis];
  const assinatura = [
    forma.id,
    comps.map((x) => x.id).sort().join("+"),
    efeitos.map((x) => x.id).sort().join("+"),
    areas.map((x) => x.id).join("+"),
  ].join("|");


  // ----- melhorias escolhidas (uma por nível) -----
  let poderF = poder;
  let danoBaseF = danoBase;
  let dotBaseF = danoBase * somaP;
  let manaF = mana;
  let recargaF = recarga;
  let alcanceF = forma.self ? 0 : forma.alcanceM;
  let duracaoExtra = 0;
  let efeitosExtras: string[] = [];
  let areaExtra: string | undefined;
  let fAreaF = fArea;
  const aplicados = entrada.upgrades ?? [];
  if (aplicados.length > 0) {
    const r = aplicarUpgrades({
      tier, reacao, poder0: poder, danoBase, somaP, den: denominador, manaExato, recarga0: recarga,
      alcanceM: alcanceF, fArea, efeitos: efeitos.map((x) => x.id), temArea: areas.length > 0,
    }, aplicados);
    erros.push(...r.erros);
    poderF = r.poder; danoBaseF = r.danoBase; dotBaseF = r.danoContinuoBase; manaF = r.mana; recargaF = r.recarga;
    alcanceF = r.alcanceM; duracaoExtra = r.duracaoExtra; efeitosExtras = r.efeitosExtras; areaExtra = r.areaExtra; fAreaF = r.fArea;
  }
  return {
    valida: erros.length === 0,
    erros,
    tier,
    slot: reacao ? "reacao" : consomeMovimento ? "acao+movimento" : "acao",
    papeis: papeisLista,
    papel: papeisLista.length === 1 ? papeisLista[0] : "hibrida",
    complexidade: termos.length - 1,
    assinatura,
    atributoAcerto: forma.marcial ? "MAN" : "INT",
    resultado: forma.resultado,
    area: fAreaF > 1,
    poder: poderF,
    danoBase: danoBaseF,
    dano: Math.round(danoBaseF * S),
    danoContinuo: Math.round(dotBaseF * S),
    tiposDano,
    penetracao: forma.penetracao ?? 0,
    mana: manaF,
    recarga: recargaF,
    manutencaoMana: manutencao ? Math.ceil(manaF * manutencao) : undefined,
    preparoTurnos: preparo,
    danoPorMana: manaF > 0 ? (danoBaseF * S) / manaF : undefined,
    danoPorTurno: (danoBaseF * S) / (1 + preparo),
    vidaMuralha: forma.vidaPorPoder ? Math.round(poderF * forma.vidaPorPoder * S) : undefined,
    testes: [...efeitos.map((x) => x.id), ...efeitosExtras].map((id) => ({ efeito: id, teste: (TERMOS.get(id) as Efeito).teste })),
    tags: tagsDeHabilidade(entrada.termos),
    alcanceM: alcanceF,
    duracaoExtra,
    efeitosExtras,
    areaExtra,
    recargaMinima: recargaMinima(poderF),
    manaMinima: manaMinima(poderF),
    upgradesAplicados: aplicados,
  };
}

/** Quase-duplicata: coincide em 3 dos 4 campos da assinatura (forma, composição, efeito, área). */
export function quaseDuplicata(a: string, b: string): boolean {
  const pa = a.split("|");
  const pb = b.split("|");
  return pa.filter((x, i) => x === pb[i]).length >= 3;
}

/** Variações: troca um termo por vez de uma categoria permitida pelo pool. */
export function variacoes(base: EntradaHabilidade, categoria: Exclude<Categoria, "FORMA">, candidatos: string[]): Array<{ termos: string[]; resultado: HabilidadeCompilada }> {
  const ja = new Set(base.termos);
  const out: Array<{ termos: string[]; resultado: HabilidadeCompilada }> = [];
  const dosMesmaCategoria = base.termos.filter((id) => TERMOS.get(id)?.categoria === categoria);
  for (const novo of candidatos) {
    if (ja.has(novo) || TERMOS.get(novo)?.categoria !== categoria) continue;
    const semUm = dosMesmaCategoria.length > 0 ? base.termos.filter((id) => id !== dosMesmaCategoria[0]) : base.termos;
    const termos = [...semUm, novo];
    const resultado = compilarHabilidade({ ...base, termos });
    if (resultado.valida) out.push({ termos, resultado });
  }
  return out;
}

export interface OpcaoUpgrade {
  id: UpgradeId;
  rotulo: string;
  tipo: "potencia" | "eficiencia";
  previa: { dano: number; danoContinuo: number; mana: number; recarga: number; poder: number; alcanceM: number };
}

/**
 * Melhorias que o sistema recomenda ao mestre para o próximo nível: só entram as que
 * compilam dentro das regras (teto do tier seguinte, mínimos de mana e recarga) e,
 * no caso de eficiência, as que de fato melhoram algo.
 */
export function sugerirUpgrades(entrada: EntradaHabilidade, pool?: ReadonlySet<string>): OpcaoUpgrade[] {
  const aplicados = entrada.upgrades ?? [];
  const base = compilarHabilidade(entrada);
  if (!base.valida) return [];
  const candidatos: UpgradeId[] = ["dano_10", "alcance_50", "duracao_1"];
  for (const t of TERMOS.values()) {
    if (t.categoria === "EFEITO" && (!pool || pool.has(t.id))) candidatos.push(`efeito:${t.id}`);
    if (t.categoria === "AREA" && !(t as Area).consomeMovimento && (!pool || pool.has(t.id))) candidatos.push(`area:${t.id}`);
  }
  candidatos.push("mana_10", "recarga_1");
  const opcoes: OpcaoUpgrade[] = [];
  for (const cand of candidatos) {
    const r = compilarHabilidade({ ...entrada, upgrades: [...aplicados, cand] });
    if (!r.valida) continue;
    const eficiencia = cand === "mana_10" || cand === "recarga_1";
    if (eficiencia && !((r.mana ?? 0) < (base.mana ?? 0) || (r.recarga ?? 0) < (base.recarga ?? 0))) continue;
    opcoes.push({
      id: cand, rotulo: rotuloUpgrade(cand), tipo: eficiencia ? "eficiencia" : "potencia",
      previa: { dano: r.dano ?? 0, danoContinuo: r.danoContinuo ?? 0, mana: r.mana ?? 0, recarga: r.recarga ?? 0, poder: r.poder ?? 0, alcanceM: r.alcanceM ?? 0 },
    });
  }
  return opcoes;
}
