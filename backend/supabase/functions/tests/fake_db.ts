import type { Db, Quem } from "../_shared/db.ts";

const clone = <T>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));

/** Banco em memória que imita as tabelas e as funções SQL usadas pelos serviços. */
export class FakeDb implements Db {
  tabelas: Record<string, any[]> = {};
  chamadas: Array<{ nome: string; args: Record<string, unknown>; como: Quem }> = [];
  private n = 0;

  t(nome: string): any[] {
    return (this.tabelas[nome] ??= []);
  }
  semear(nome: string, linhas: any[]) {
    for (const l of linhas) this.t(nome).push(clone(l));
  }
  achar(nome: string, valor: string, pk = "id") {
    return this.t(nome).find((r) => r[pk] === valor);
  }
  chamou(nome: string) {
    return this.chamadas.filter((c) => c.nome === nome);
  }

  async obter<T>(tabela: string, valor: string, pk = "id"): Promise<T | null> {
    return clone(this.achar(tabela, valor, pk) ?? null) as T | null;
  }
  async listar<T>(tabela: string, filtro: Record<string, unknown> = {}): Promise<T[]> {
    return clone(this.t(tabela).filter((r) => Object.entries(filtro).every(([k, v]) => r[k] === v))) as T[];
  }
  async inserir<T>(tabela: string, linha: Record<string, unknown>): Promise<T> {
    const nova: any = clone(linha);
    if (tabela !== "combate_segredos" && nova.id === undefined) nova.id = `${tabela}_${++this.n}`;
    this.t(tabela).push(nova);
    if (tabela === "itens") this.auditarItem(null, nova);
    return clone(nova) as T;
  }
  async atualizar(tabela: string, valor: string, patch: Record<string, unknown>, pk = "id"): Promise<void> {
    const r = this.achar(tabela, valor, pk);
    if (!r) throw new Error(`atualizar: ${tabela}/${valor} não existe`);
    const antes = clone(r);
    Object.assign(r, clone(patch));
    if (tabela === "personagens") this.auditarPersonagem(antes, r);
    if (tabela === "itens") this.auditarItem(antes, r);
  }
  async excluir(tabela: string, valor: string, pk = "id"): Promise<void> {
    const i = this.t(tabela).findIndex((r) => r[pk] === valor);
    if (i < 0) throw new Error(`excluir: ${tabela}/${valor} não existe`);
    const [antes] = this.t(tabela).splice(i, 1);
    if (tabela === "itens") this.auditarItem(antes, null);
  }

  /** Imita os gatilhos de auditoria do banco (migração 0600). */
  private static CAMPOS = ["nome", "idade", "altura_m", "peso_kg", "atributos", "especializacoes", "fontes", "nivel", "objetivos_concluidos", "pontos_atributo_pendentes", "pontos_especializacao", "moedas", "desespero", "mortes", "flags", "tracos", "modificadores", "estado", "controle", "tipo", "andar_atual", "atributos_confirmados", "visibilidade_ficha", "nomeado", "condicoes_renascimento"];
  private auditarPersonagem(antes: any, depois: any) {
    const a: any = {};
    const d: any = {};
    for (const k of FakeDb.CAMPOS) if (JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) { a[k] = clone(antes[k]); d[k] = clone(depois[k]); }
    if (Object.keys(d).length > 0) {
      this.t("eventos").push({ id: ++this.n, campanha_id: depois.campanha_id, tipo: "ficha_alterada", visibilidade: "mestre", visivel_para: [], dados: { personagem: depois.id, campos: Object.keys(d) }, alvo_tabela: "personagens", alvo_id: depois.id, antes: a, depois: d, revertido_em: null });
    }
  }
  private auditarItem(antes: any, depois: any) {
    const ref = depois ?? antes;
    if (antes && depois && JSON.stringify(antes) === JSON.stringify(depois)) return;
    this.t("eventos").push({ id: ++this.n, campanha_id: ref.campanha_id, tipo: "item_alterado", visibilidade: "mestre", visivel_para: [], dados: { personagem: (depois?.personagem_id ?? antes?.personagem_id) ?? null, item: ref.id, operacao: !antes ? "insert" : !depois ? "delete" : "update" }, alvo_tabela: "itens", alvo_id: ref.id, antes: clone(antes), depois: clone(depois), revertido_em: null });
  }
  async upsert(tabela: string, linha: Record<string, unknown>, conflito: string[]): Promise<void> {
    const r = this.t(tabela).find((x) => conflito.every((k) => x[k] === linha[k]));
    if (r) Object.assign(r, clone(linha));
    else this.t(tabela).push(clone(linha));
  }

  async rpc<T>(nome: string, args: Record<string, unknown>, como: Quem = "servidor"): Promise<T> {
    this.chamadas.push({ nome, args: clone(args), como });
    const falha = (msg: string, code?: string) => Object.assign(new Error(msg), { code });
    switch (nome) {
      case "aplicar_acao_combate": {
        const c = this.achar("combates", args.p_combate as string);
        if (!c) throw falha("Combate não encontrado.");
        if (c.rev !== args.p_rev) throw falha("Conflito", "40001");
        const r = clone(args.p_resultado) as any;
        if (r.combate) Object.assign(c, r.combate);
        for (const p of r.participantes ?? []) {
          const { id, ...resto } = p;
          Object.assign(this.achar("combate_participantes", id), resto);
        }
        for (const s of r.segredos ?? []) this.achar("combate_segredos", s.participante_id, "participante_id").estado_real = s.estado_real;
        for (const p of r.personagens ?? []) Object.assign(this.achar("personagens", p.id), { vida_atual: p.vida_atual, mana_atual: p.mana_atual });
        for (const ev of r.eventos ?? []) this.t("eventos").push({ campanha_id: c.campanha_id, combate_id: c.id, ...ev });
        c.rev += 1;
        return c.rev as T;
      }
      case "aplicar_renascimento": {
        const p = this.achar("personagens", args.p_personagem as string);
        p.mortes += 1;
        p.desespero = Math.min(100, p.desespero + Number(args.p_desespero_ganho));
        p.vida_atual = args.p_vida;
        p.mana_atual = args.p_mana;
        return p.mortes as T;
      }
      case "aplicar_morte_verdadeira": {
        const p = this.achar("personagens", args.p_personagem as string);
        Object.assign(p, { estado: "morte_verdadeira", controle: "mestre", tipo: "npc", condicoes_renascimento: args.p_condicoes });
        return undefined as T;
      }
      case "aplicar_criacao_ficha": {
        const f = args.p_ficha as any;
        const pid = `pj_${++this.n}`;
        this.t("personagens").push({
          id: pid, campanha_id: args.p_campanha, dono_id: args.p_usuario, tipo: "pj", controle: "jogador", estado: "vivo", nomeado: false,
          moedas: 100, mortes: 0, desespero: 0, nivel: 1, atributos: {}, vida_atual: 0, mana_atual: 0, resto_vida: 0, resto_mana: 0,
          atributos_confirmados: false, modificadores: [], especializacoes: [], flags: [], tracos: [], condicoes: [], pontos_atributo_pendentes: 0,
          andar_atual: 0, fontes: {}, ...f,
        });
        const rid = `rol_${++this.n}`;
        this.t("rolagens_iniciais").push({ id: rid, campanha_id: args.p_campanha, usuario_id: args.p_usuario, personagem_id: pid, valores: args.p_valores, dados: args.p_dados, usada: false, rascunho: {} });
        return { personagem_id: pid, rolagem_id: rid } as T;
      }
      case "aplicar_confirmacao_atributos": {
        const r = this.achar("rolagens_iniciais", args.p_rolagem as string);
        if (r.usada) throw falha("Os atributos desta ficha já foram confirmados.");
        const p = this.achar("personagens", r.personagem_id);
        const antes = clone(p);
        Object.assign(p, { atributos: args.p_atributos, vida_atual: args.p_vida, mana_atual: args.p_mana, atributos_confirmados: true });
        this.auditarPersonagem(antes, p);
        r.usada = true;
        return undefined as T;
      }
      case "marcar_evento_revertido": {
        const e = this.t("eventos").find((x) => x.id === args.p_evento);
        if (!e || e.revertido_em) throw falha("Evento inválido.");
        e.revertido_em = "agora";
        return undefined as T;
      }
      case "aplicar_compra": {
        const p = this.achar("personagens", args.p_personagem as string);
        const preco = args.p_preco as number;
        if (p.moedas < preco) throw falha("Moedas insuficientes.");
        p.moedas -= preco;
        const it = args.p_item as any;
        this.t("itens").push({ id: `item_${++this.n}`, campanha_id: p.campanha_id, personagem_id: p.id, nome: it.nome, dados: it.dados, local: "carregado", quantidade: 1, peso_kg: it.peso_kg ?? 0 });
        return p.moedas as T;
      }
      case "aplicar_venda": {
        const p = this.achar("personagens", args.p_personagem as string);
        const i = this.t("itens").findIndex((x) => x.id === args.p_item);
        this.t("itens").splice(i, 1);
        p.moedas += args.p_valor as number;
        return p.moedas as T;
      }
      case "aplicar_upgrade": {
        const o = this.achar("ofertas", args.p_oferta as string);
        if (!o || o.estado !== "pendente") throw falha("Oferta de melhoria indisponível.");
        const ph = this.achar("personagem_habilidades", args.p_habilidade as string);
        if (ph.nivel - 1 <= ph.upgrades.length) throw falha("Não há melhoria disponível neste nível.");
        ph.upgrades.push(args.p_upgrade);
        o.estado = "aceita";
        return undefined as T;
      }
      case "aplicar_classe": {
        const o = this.achar("ofertas", args.p_oferta as string);
        if (!o || o.estado !== "pendente") throw falha("Proposta de classe indisponível.");
        this.achar("personagens", o.personagem_id).fontes = args.p_fontes;
        o.estado = "aceita";
        return undefined as T;
      }
      case "avancar_relogio": {
        const r = this.achar("relogios", args.p_campanha as string, "campanha_id");
        if (r) r.relogio_s += args.p_segundos as number;
        return undefined as T;
      }
      default:
        throw new Error(`rpc não emulado: ${nome}`);
    }
  }
}

/** RNG roteirizado: devolve o d20 pedido em cada chamada (cíclico). */
export function dados(...valores: number[]): () => number {
  let i = 0;
  return () => (valores[i++ % valores.length]! - 0.5) / 20;
}

export function atributos(extra: Record<string, number> = {}) {
  return { FOR: 10, RES: 10, FUR: 10, AGI: 10, MAN: 10, SOB: 10, VON: 10, CAR: 10, INT: 10, CON: 10, PER: 10, ...extra };
}
