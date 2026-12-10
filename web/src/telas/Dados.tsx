import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, EventoLinha } from "../api";
import { ATRIBUTOS_INFO } from "../atributos";
import { EXEMPLOS, TIPOS_DA_MESA, VARIAVEIS_AJUDA, linhaDaMesa, montarPedido } from "../dados";
import type { FormPedido } from "../dados";
import { useAoVivo, useMeuPersonagem } from "../hooks";
import { DIFICULDADES } from "../regras/index.js";
import type { Dificuldade } from "../regras/index.js";

interface Modelo { chave: string; nome: string; publico: boolean; dados: { formula: string; descricao?: string } }
type Aba = "formula" | "teste" | "modelo";
const ABAS: Array<[Aba, string]> = [["formula", "Fórmula"], ["teste", "Teste"], ["modelo", "Modelos"]];

/** Rolador da mesa: fórmulas livres, testes de atributo com a conta aberta e modelos do mestre, mais o registro e o chat. */
export default function Dados({ campanha, mestre }: { campanha: CampanhaResumo; mestre: boolean }) {
  const { pj } = useMeuPersonagem(campanha.id);
  const [aba, setAba] = useState<Aba>("formula");
  const [formula, setFormula] = useState("");
  const [rotulo, setRotulo] = useState("");
  const [atributo, setAtributo] = useState("");
  const [dificuldade, setDificuldade] = useState("");
  const [soMestre, setSoMestre] = useState(false);
  const [extras, setExtras] = useState({ personagemId: "", cd: "", modo: "normal" as "normal" | "vantagem" | "desvantagem", bonus: "", tags: "" });
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [fichas, setFichas] = useState<Array<{ id: string; nome: string }>>([]);
  const [feed, setFeed] = useState<EventoLinha[]>([]);
  const [ultimo, setUltimo] = useState<Record<string, any> | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [texto, setTexto] = useState("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("eventos").select("id, tipo, dados").eq("campanha_id", campanha.id).in("tipo", TIPOS_DA_MESA).order("id", { ascending: false }).limit(30);
    setFeed((data ?? []) as EventoLinha[]);
  }, [campanha.id]);
  useEffect(() => { void carregar(); }, [carregar]);
  useAoVivo(`mesa-${campanha.id}`, [{ tabela: "eventos", filtro: `campanha_id=eq.${campanha.id}` }], () => { void carregar(); });

  useEffect(() => {
    supabase.from("biblioteca").select("chave, nome, publico, dados").eq("campanha_id", campanha.id).eq("tipo", "rolagem").order("nome").then(({ data }) => setModelos((data ?? []) as Modelo[]));
    if (mestre) supabase.from("personagens").select("id, nome").eq("campanha_id", campanha.id).eq("tipo", "pj").eq("atributos_confirmados", true).order("nome").then(({ data }) => setFichas((data ?? []) as Array<{ id: string; nome: string }>));
  }, [campanha.id, mestre]);

  async function rolar(sobre?: Partial<FormPedido>) {
    setErro("");
    const f: FormPedido = { aba, formula, atributo, dificuldade, modelo: "", rotulo, soMestre, mestre: mestre ? extras : undefined, ...sobre };
    const p = montarPedido(campanha.id, f);
    if (!p.corpo) return setErro(p.erros[0]!);
    setOcupado(true);
    try {
      setUltimo(await chamar<Record<string, any>>("rolar", p.corpo));
      await carregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  async function falar() {
    const t = texto.trim();
    if (!t) return;
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("eventos").insert({
      campanha_id: campanha.id, autor_id: u.user!.id, tipo: "chat", visibilidade: "publico", dados: { autor: mestre ? "Mestre" : pj?.nome ?? "Jogador", texto: t.slice(0, 500) },
    });
    if (error) setErro(error.message);
    else { setTexto(""); await carregar(); }
  }

  const destaque = ultimo ? (ultimo.tipo === "teste" ? ultimo.teste.total : ultimo.resultado?.lista ? null : ultimo.resultado?.total) : null;
  const t = ultimo?.teste;

  return (
    <section>
      <h2>Dados</h2>
      <nav className="sub-abas" aria-label="Forma de rolar">
        {ABAS.map(([id, nome]) => <button key={id} aria-current={aba === id ? "page" : undefined} onClick={() => setAba(id)}>{nome}</button>)}
      </nav>

      {aba === "formula" && (
        <div className="formulario">
          <label>Fórmula<input value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="2d6+3, 4d6kh3, 5d6>=5, 11#5d4dl1" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
          <div className="escolha">
            {EXEMPLOS.map((x) => <button key={x.formula} type="button" className="chip" title={x.descricao} onClick={() => setFormula(x.formula)}>{x.formula}</button>)}
          </div>
          <details className="ajuda">
            <summary>Como escrever fórmulas</summary>
            <ul className="lista-simples">
              <li>Dados: <code>2d6</code>, <code>d20</code>, <code>d%</code>. Some, subtraia, multiplique e use parênteses.</li>
              <li><code>kh</code> e <code>kl</code> mantêm os maiores ou menores; <code>dh</code> e <code>dl</code> descartam.</li>
              <li><code>!</code> explode no máximo; <code>r</code> rerrola o menor; <code>&gt;=5</code> conta os sucessos.</li>
              <li><code>11#fórmula</code> repete a fórmula 11 vezes.</li>
              {VARIAVEIS_AJUDA.map((v) => <li key={v.nome}><code>{v.nome}</code>: {v.descricao}.</li>)}
            </ul>
            <p className="mudo pequeno">{EXEMPLOS.map((x) => `${x.formula}: ${x.descricao}`).join(". ")}.</p>
          </details>
          <label>Nome da rolagem (opcional)<input value={rotulo} onChange={(e) => setRotulo(e.target.value)} placeholder="Dano da espada" /></label>
          <button className="primario" disabled={ocupado || !formula.trim()} onClick={() => rolar()}>Rolar</button>
        </div>
      )}

      {aba === "teste" && (
        <div className="formulario">
          {!pj && !mestre && <p className="aviso">Termine a sua ficha para testar atributos.</p>}
          <fieldset className="escolha-itens">
            <legend>Atributo</legend>
            <div className="escolha">{ATRIBUTOS_INFO.map((a) => <button key={a.id} type="button" className="chip" aria-pressed={atributo === a.id} onClick={() => setAtributo(a.id)}>{a.nome}</button>)}</div>
          </fieldset>
          <fieldset className="escolha-itens">
            <legend>Dificuldade</legend>
            <div className="escolha">
              <button type="button" className="chip" aria-pressed={dificuldade === ""} onClick={() => setDificuldade("")}>Sem CD</button>
              {(Object.keys(DIFICULDADES) as Dificuldade[]).map((d) => <button key={d} type="button" className="chip" aria-pressed={dificuldade === d} onClick={() => setDificuldade(d)}>{DIFICULDADES[d].rotulo}</button>)}
            </div>
          </fieldset>
          <p className="mudo pequeno">O teste soma o seu modificador no andar, a maestria e a especialização que combinar. Sem CD, só se vê o total.</p>
          <button className="primario" disabled={ocupado || !atributo} onClick={() => rolar()}>Testar</button>
        </div>
      )}

      {aba === "modelo" && (
        modelos.length === 0 ? <p className="vazio">Nenhum modelo de rolagem ainda. O mestre os cria na Biblioteca.</p> : (
          <ul className="livro">
            {modelos.map((m) => (
              <li key={m.chave} className="linha-atributo estatica">
                <span className="info"><strong>{m.nome}</strong><small>{m.dados.formula}{m.dados.descricao ? `. ${m.dados.descricao}` : ""}{mestre && !m.publico ? " (só o mestre vê)" : ""}</small></span>
                <button className="secundario" disabled={ocupado} onClick={() => rolar({ aba: "modelo", modelo: m.chave })}>Rolar</button>
              </li>
            ))}
          </ul>
        )
      )}

      <label className="marcar"><input type="checkbox" checked={soMestre} onChange={(e) => setSoMestre(e.target.checked)} /> {mestre ? "Rolar em segredo (só o mestre vê)" : "Rolar só para o mestre"}</label>

      {mestre && (
        <details className="ajuda">
          <summary>Opções do mestre</summary>
          <div className="formulario">
            <label>Rolar por<select value={extras.personagemId} onChange={(e) => setExtras({ ...extras, personagemId: e.target.value })}><option value="">Minha ficha, se tiver</option>{fichas.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
            <div className="duplo">
              <label>CD<input inputMode="numeric" value={extras.cd} onChange={(e) => setExtras({ ...extras, cd: e.target.value })} /></label>
              <label>Modo<select value={extras.modo} onChange={(e) => setExtras({ ...extras, modo: e.target.value as typeof extras.modo })}><option value="normal">Normal</option><option value="vantagem">Vantagem</option><option value="desvantagem">Desvantagem</option></select></label>
              <label>Bônus extra<input inputMode="numeric" value={extras.bonus} onChange={(e) => setExtras({ ...extras, bonus: e.target.value })} /></label>
            </div>
            <label>Contexto (marcas, separadas por vírgula)<input value={extras.tags} onChange={(e) => setExtras({ ...extras, tags: e.target.value })} placeholder="escuridao, montado" /></label>
          </div>
        </details>
      )}

      {erro && <p className="erro" role="alert">{erro}</p>}
      {ultimo && (
        <div className="previa resultado" aria-live="polite">
          {destaque !== null && destaque !== undefined && <p className="resultado-grande">{destaque}</p>}
          <p>{linhaDaMesa({ tipo: "rolagem", dados: ultimo })}</p>
          {t?.chance !== undefined && <p className="mudo pequeno">Chance de sucesso era de {Math.round(t.chance * 100)}%{t.critico === false && t.chanceCritico ? `, de crítico ${Math.round(t.chanceCritico * 100)}%` : ""}.</p>}
        </div>
      )}

      <h3>Mesa</h3>
      <div className="formulario em-linha">
        <label>Mensagem<input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} onKeyDown={(e) => { if (e.key === "Enter") void falar(); }} /></label>
        <button className="secundario" disabled={!texto.trim()} onClick={falar}>Enviar</button>
      </div>
      {feed.length === 0 ? <p className="mudo">Ainda não rolou nem se falou nada.</p> : (
        <ol className="registro">
          {feed.map((e) => { const l = linhaDaMesa(e); return l ? <li key={e.id}>{l}</li> : null; })}
        </ol>
      )}
    </section>
  );
}
