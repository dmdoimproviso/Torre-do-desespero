import { useEffect, useState } from "react";
import { mensagemDe, supabase } from "../api";
import { ATRIBUTOS_INFO } from "../atributos";
import {
  CATEGORIAS_ARMA, CATEGORIAS_ARMADURA, CATEGORIAS_DE_PRECO, RARIDADES_LISTA, ROTULO_CATEGORIA_ARMA, ROTULO_CATEGORIA_MATERIAL, ROTULO_PECA, ROTULO_RARIDADE,
  ROTULO_TIPO_ITEM, categoriaPrecoAuto, formDeItem, formDeLoja, formDeMaterial, itemVazio, lojaVazia, materialVazio, montarItem, montarLoja, montarMaterial,
  OFICIO_DA_CATEGORIA, precoDoItem,
} from "../itens";
import type { CategoriaMaterial, DadosItem, FormItem, FormLoja, FormMaterial, TipoItem } from "../itens";
import type { Atributo, CategoriaArma, CategoriaArmadura, ItemPreco, PecaArmadura, Qualidade, Raridade } from "../regras/index.js";
import { PECAS_ARMADURA } from "../regras/index.js";
import { EXEMPLOS, VARIAVEIS_AJUDA, conferirFormula, montarModelo } from "../dados";
import { Rodape } from "./EditorBase";
import type { PropsEditor } from "./EditorBase";

const Raridades = ({ valor, aoMudar, rotulo }: { valor: Raridade; aoMudar: (r: Raridade) => void; rotulo: string }) => (
  <label>{rotulo}<select value={valor} onChange={(e) => aoMudar(e.target.value as Raridade)}>{RARIDADES_LISTA.map((r) => <option key={r} value={r}>{ROTULO_RARIDADE[r]}</option>)}</select></label>
);

export function EditorItem({ inicial, aoSalvar, aoCancelar }: PropsEditor) {
  const [f, setF] = useState<FormItem>(() => (inicial ? formDeItem(inicial.nome, inicial.dados as Partial<DadosItem>) : itemVazio()));
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const campo = <K extends keyof FormItem>(k: K, v: FormItem[K]) => setF({ ...f, [k]: v });
  const montado = montarItem(f);
  const auto = categoriaPrecoAuto(f);

  async function salvar() {
    setErros([]);
    if (!montado.dados) return setErros(montado.erros);
    setOcupado(true);
    try { await aoSalvar(f.nome.trim(), montado.dados as unknown as Record<string, unknown>, false, inicial); } catch (e) { setErros([mensagemDe(e)]); setOcupado(false); }
  }

  return (
    <div className="formulario">
      <h3>{inicial ? `Editar ${inicial.nome}` : "Novo item"}</h3>
      <label>Nome<input value={f.nome} onChange={(e) => campo("nome", e.target.value)} disabled={!!inicial} /></label>
      <label>Tipo<select value={f.tipo} onChange={(e) => campo("tipo", e.target.value as TipoItem)}>{(Object.keys(ROTULO_TIPO_ITEM) as TipoItem[]).map((t) => <option key={t} value={t}>{ROTULO_TIPO_ITEM[t]}</option>)}</select></label>
      {f.tipo === "arma" && (
        <div className="duplo">
          <label>Categoria<select value={f.categoriaArma} onChange={(e) => campo("categoriaArma", e.target.value as CategoriaArma)}>{CATEGORIAS_ARMA.map((c) => <option key={c} value={c}>{ROTULO_CATEGORIA_ARMA[c]}</option>)}</select></label>
          <label>Dano<select value={f.tipoDano} onChange={(e) => campo("tipoDano", e.target.value as FormItem["tipoDano"])}><option value="impacto">Impacto</option><option value="cortante">Cortante</option><option value="perfurante">Perfurante</option></select></label>
          <label>Qualidade<select value={f.qualidade} onChange={(e) => campo("qualidade", e.target.value as Qualidade)}>{(["comum", "fina", "rara", "epica", "lendaria"] as Qualidade[]).map((q) => <option key={q} value={q}>{q === "epica" ? "Épica" : q === "lendaria" ? "Lendária" : q.charAt(0).toUpperCase() + q.slice(1)}</option>)}</select></label>
        </div>
      )}
      {f.tipo === "armadura" && (
        <>
          <div className="duplo">
            <label>Peça<select value={f.peca} onChange={(e) => campo("peca", e.target.value as PecaArmadura)}>{PECAS_ARMADURA.map((p) => <option key={p} value={p}>{ROTULO_PECA[p]}</option>)}</select></label>
            <label>Categoria<select value={f.categoriaArmadura} onChange={(e) => campo("categoriaArmadura", e.target.value as CategoriaArmadura)}>{CATEGORIAS_ARMADURA.map((c) => <option key={c} value={c}>{c === "media" ? "Média" : c === "magica" ? "Mágica" : c.charAt(0).toUpperCase() + c.slice(1)}</option>)}</select></label>
          </div>
          <label>Elementos cobertos (até 2, separados por vírgula)<input value={f.cobertura} onChange={(e) => campo("cobertura", e.target.value)} placeholder="fogo, agua" /></label>
        </>
      )}
      <div className="duplo">
        <Raridades valor={f.raridade} aoMudar={(r) => campo("raridade", r)} rotulo="Raridade" />
        <label>Rank (andar de forja)<input inputMode="numeric" value={f.rank} onChange={(e) => campo("rank", e.target.value)} /></label>
        <label>Peso (kg)<input inputMode="decimal" value={f.pesoKg} onChange={(e) => campo("pesoKg", e.target.value)} /></label>
      </div>
      <label>
        Preço base
        <select value={f.precoBase} onChange={(e) => campo("precoBase", e.target.value as FormItem["precoBase"])}>
          <option value="auto">{auto ? `Pelo tipo (${auto.replace("_", " ")})` : "Pelo tipo (sem preço)"}</option>
          <option value="nenhum">Sem preço (não se compra nem se vende)</option>
          {CATEGORIAS_DE_PRECO.map((c: ItemPreco) => <option key={c} value={c}>{c.replace("_", " ")}</option>)}
        </select>
      </label>
      <fieldset className="escolha-itens">
        <legend>Bônus de atributo enquanto equipado</legend>
        {f.bonus.map((b, i) => (
          <div key={i} className="duplo">
            <label>Atributo<select value={b.atributo} onChange={(e) => campo("bonus", f.bonus.map((x, j) => (j === i ? { ...x, atributo: e.target.value as Atributo | "" } : x)))}><option value="">Nenhum</option>{ATRIBUTOS_INFO.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
            <label>Valor<input inputMode="numeric" value={b.valor} onChange={(e) => campo("bonus", f.bonus.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} /></label>
          </div>
        ))}
      </fieldset>
      <label>Descrição<textarea rows={2} value={f.descricao} onChange={(e) => campo("descricao", e.target.value)} /></label>
      {montado.dados && precoDoItem(montado.dados, 0) !== undefined && <p className="mudo">Preço de compra no rank do item: {precoDoItem(montado.dados, 0)} moedas.</p>}
      <Rodape erros={erros} ocupado={ocupado} aoSalvar={salvar} aoCancelar={aoCancelar} />
    </div>
  );
}

export function EditorMaterial({ inicial, aoSalvar, aoCancelar }: PropsEditor) {
  const [f, setF] = useState<FormMaterial>(() => (inicial ? formDeMaterial(inicial.nome, inicial.dados) : materialVazio()));
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const campo = <K extends keyof FormMaterial>(k: K, v: FormMaterial[K]) => setF({ ...f, [k]: v });
  const montado = montarMaterial(f);

  async function salvar() {
    setErros([]);
    if (!montado.dados) return setErros(montado.erros);
    setOcupado(true);
    try { await aoSalvar(f.nome.trim(), montado.dados, false, inicial); } catch (e) { setErros([mensagemDe(e)]); setOcupado(false); }
  }

  return (
    <div className="formulario">
      <h3>{inicial ? `Editar ${inicial.nome}` : "Novo material"}</h3>
      <label>Nome<input value={f.nome} onChange={(e) => campo("nome", e.target.value)} disabled={!!inicial} /></label>
      <div className="duplo">
        <label>Categoria<select value={f.categoria} onChange={(e) => campo("categoria", e.target.value as CategoriaMaterial)}>{(Object.keys(ROTULO_CATEGORIA_MATERIAL) as CategoriaMaterial[]).map((c) => <option key={c} value={c}>{ROTULO_CATEGORIA_MATERIAL[c]}</option>)}</select></label>
        <Raridades valor={f.raridade} aoMudar={(r) => campo("raridade", r)} rotulo="Raridade" />
      </div>
      <div className="duplo">
        <label>Andar<input inputMode="numeric" value={f.andar} onChange={(e) => campo("andar", e.target.value)} /></label>
        <label>Peso por unidade (kg)<input inputMode="decimal" value={f.pesoKg} onChange={(e) => campo("pesoKg", e.target.value)} /></label>
      </div>
      <label>Biomas onde ocorre (separados por vírgula)<input value={f.biomas} onChange={(e) => campo("biomas", e.target.value)} placeholder="pantano, floresta" /></label>
      <label>Marcas (separadas por vírgula)<input value={f.tags} onChange={(e) => campo("tags", e.target.value)} placeholder="cura, veneno" /></label>
      <label>Descrição<textarea rows={2} value={f.descricao} onChange={(e) => campo("descricao", e.target.value)} /></label>
      {montado.dados && (
        <p className="mudo">
          Ofício da coleta: {OFICIO_DA_CATEGORIA[f.categoria]} (especialização de Sobrevivência com essa marca). Dificuldade pela raridade; {montado.dados.pontos_propriedade} ponto(s) de propriedade na criação de itens.
        </p>
      )}
      <Rodape erros={erros} ocupado={ocupado} aoSalvar={salvar} aoCancelar={aoCancelar} />
    </div>
  );
}

interface ItemBiblioteca { chave: string; nome: string; dados: Partial<DadosItem> }

export function EditorLoja({ campanha, inicial, aoSalvar, aoCancelar }: PropsEditor) {
  const [f, setF] = useState<FormLoja>(() => (inicial ? formDeLoja(inicial.nome, inicial.publico, inicial.dados) : lojaVazia()));
  const [itens, setItens] = useState<ItemBiblioteca[]>([]);
  const [novo, setNovo] = useState("");
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    supabase.from("biblioteca").select("chave, nome, dados").eq("campanha_id", campanha.id).eq("tipo", "item").order("nome")
      .then(({ data }) => setItens((data ?? []) as ItemBiblioteca[]));
  }, [campanha.id]);
  const porChave = Object.fromEntries(itens.map((i) => [i.chave, i.dados]));

  async function salvar() {
    setErros([]);
    const m = montarLoja(f, porChave);
    if (!m.dados) return setErros(m.erros);
    setOcupado(true);
    try { await aoSalvar(f.nome.trim(), m.dados as unknown as Record<string, unknown>, f.publico, inicial); } catch (e) { setErros([mensagemDe(e)]); setOcupado(false); }
  }
  function adicionar() {
    const item = itens.find((i) => i.chave === novo);
    if (!item || f.estoque.some((e) => e.ref === item.chave)) return;
    setF({ ...f, estoque: [...f.estoque, { ref: item.chave, nome: item.nome, qtd: "", preco: "" }] });
    setNovo("");
  }

  return (
    <div className="formulario">
      <h3>{inicial ? `Editar ${inicial.nome}` : "Nova loja"}</h3>
      <label>Nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} disabled={!!inicial} placeholder="Ferreiro da Vila Baixa" /></label>
      <div className="duplo">
        <label>Andar<input inputMode="numeric" value={f.andar} onChange={(e) => setF({ ...f, andar: e.target.value })} /></label>
        <Raridades valor={f.raridadeMax} aoMudar={(r) => setF({ ...f, raridadeMax: r })} rotulo="Raridade máxima à venda" />
        <label>Renova em (dias)<input inputMode="numeric" value={f.renovacao} onChange={(e) => setF({ ...f, renovacao: e.target.value })} /></label>
      </div>
      <label className="marcar"><input type="checkbox" checked={f.publico} onChange={(e) => setF({ ...f, publico: e.target.checked })} /> Aberta aos jogadores</label>
      <h3>Estoque</h3>
      {f.estoque.length === 0 ? <p className="mudo">Nenhum item à venda.</p> : f.estoque.map((e, i) => (
        <fieldset key={e.ref} className="escolha-itens">
          <legend>{e.nome}{(() => { const p = precoDoItem(porChave[e.ref] ?? {}, Number(f.andar) || 0); return p !== undefined ? `, ${p} moedas` : ""; })()}</legend>
          <div className="duplo">
            <label>Quantidade (vazio: ilimitado)<input inputMode="numeric" value={e.qtd} onChange={(x) => setF({ ...f, estoque: f.estoque.map((y, j) => (j === i ? { ...y, qtd: x.target.value } : y)) })} /></label>
            <label>Preço fixo (opcional)<input inputMode="numeric" value={e.preco} onChange={(x) => setF({ ...f, estoque: f.estoque.map((y, j) => (j === i ? { ...y, preco: x.target.value } : y)) })} /></label>
            <button type="button" className="secundario" onClick={() => setF({ ...f, estoque: f.estoque.filter((_, j) => j !== i) })}>Tirar</button>
          </div>
        </fieldset>
      ))}
      <div className="duplo">
        <label>Item da biblioteca<select value={novo} onChange={(e) => setNovo(e.target.value)}><option value="">Escolha</option>{itens.filter((i) => !f.estoque.some((e) => e.ref === i.chave)).map((i) => <option key={i.chave} value={i.chave}>{i.nome}</option>)}</select></label>
        <button type="button" className="secundario" disabled={!novo} onClick={adicionar}>Adicionar ao estoque</button>
      </div>
      <Rodape erros={erros} ocupado={ocupado} aoSalvar={salvar} aoCancelar={aoCancelar} />
    </div>
  );
}

export function EditorRolagem({ inicial, aoSalvar, aoCancelar }: PropsEditor) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [formula, setFormula] = useState<string>(inicial?.dados.formula ?? "");
  const [descricao, setDescricao] = useState<string>(inicial?.dados.descricao ?? "");
  const [tags, setTags] = useState<string>(((inicial?.dados.tags ?? []) as string[]).join(", "));
  const [publico, setPublico] = useState(inicial?.publico ?? true);
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const conferido = formula.trim() ? conferirFormula(formula) : null;

  async function salvar() {
    setErros([]);
    const m = montarModelo({ nome, formula, descricao, tags, publico });
    if (!m.dados) return setErros(m.erros);
    setOcupado(true);
    try { await aoSalvar(nome.trim(), m.dados, publico, inicial); } catch (e) { setErros([mensagemDe(e)]); setOcupado(false); }
  }

  return (
    <div className="formulario">
      <h3>{inicial ? `Editar ${inicial.nome}` : "Novo modelo de rolagem"}</h3>
      <p className="mudo">Uma fórmula pronta que os jogadores rolam em um toque, na aba Dados. As variáveis vêm da ficha de quem rola.</p>
      <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} disabled={!!inicial} placeholder="Teste de sorte, Dano de queda" /></label>
      <label>Fórmula<input value={formula} onChange={(e) => setFormula(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="d20+@modSOB+@esp" /></label>
      {conferido && (conferido.ok ? <p className="mudo pequeno">Fórmula válida.</p> : <p className="erro">{conferido.erro}</p>)}
      <div className="escolha">{EXEMPLOS.map((x) => <button key={x.formula} type="button" className="chip" title={x.descricao} onClick={() => setFormula(x.formula)}>{x.formula}</button>)}</div>
      <details className="ajuda">
        <summary>Variáveis disponíveis</summary>
        <ul className="lista-simples">{VARIAVEIS_AJUDA.map((v) => <li key={v.nome}><code>{v.nome}</code>: {v.descricao}.</li>)}</ul>
      </details>
      <label>Descrição para o jogador<input value={descricao} onChange={(e) => setDescricao(e.target.value)} /></label>
      <label>Contexto para a especialização (marcas, separadas por vírgula)<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="sorte, jogo" /></label>
      <label className="marcar"><input type="checkbox" checked={publico} onChange={(e) => setPublico(e.target.checked)} /> Visível aos jogadores (aparece em Dados, Modelos)</label>
      <Rodape erros={erros} ocupado={ocupado} aoSalvar={salvar} aoCancelar={aoCancelar} />
    </div>
  );
}
