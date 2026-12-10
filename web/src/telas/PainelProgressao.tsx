import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, HabilidadeFicha, OfertaLinha, Personagem } from "../api";
import { ATRIBUTOS_INFO } from "../atributos";
import {
  ROTULO_LARGURA, agruparEspecializacoes, montarEspecializacao, nomeSugerido,
  ofertaDeHabilidade, previaEmTexto, progressoDaHabilidade, textoDaEspecializacao, vagasDeMelhoria,
} from "../habilidades";
import type { FormEspecializacao, Previa } from "../habilidades";
import { rotuloUpgrade } from "../regras/index.js";
import SeletorDeTermos, { HABILIDADE_VAZIA, compilarValor } from "./SeletorDeTermos";
import type { ValorHabilidade } from "./SeletorDeTermos";
import type { Atributo, Largura } from "../regras/index.js";

interface Opcao { id: string; rotulo: string; tipo: string; previa: Previa }

/** Habilidades da ficha: progresso, estudo e liberação das melhorias que o jogador vai poder escolher. */
export function HabilidadesDoMestre({ ficha }: { ficha: Personagem }) {
  const [habs, setHabs] = useState<HabilidadeFicha[] | null>(null);
  const [rec, setRec] = useState<{ id: string; opcoes: Opcao[]; marcadas: string[] } | null>(null);
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("personagem_habilidades").select("*").eq("personagem_id", ficha.id).order("criado_em");
    setHabs((data ?? []) as HabilidadeFicha[]);
  }, [ficha.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  async function agir(tarefa: () => Promise<string>) {
    setErro("");
    setMsg("");
    try { setMsg(await tarefa()); await carregar(); } catch (e) { setErro(mensagemDe(e)); }
  }
  const estudar = (h: HabilidadeFicha) => agir(async () => {
    const r = await chamar<{ marcasOferecidas: number; subiu: { de: number; para: number } | null }>("estudar", { habilidade_id: h.id });
    return `Estudo feito: ${r.marcasOferecidas} marcas oferecidas${r.subiu ? `. Subiu do nível ${r.subiu.de} para o ${r.subiu.para}: há melhoria a liberar` : ""}.`;
  });
  const recomendar = (h: HabilidadeFicha) => agir(async () => {
    const r = await chamar<{ opcoes: Opcao[] }>("melhorias", { acao: "sugerir", habilidade_id: h.id });
    setRec({ id: h.id, opcoes: r.opcoes, marcadas: [] });
    return r.opcoes.length === 0 ? "O sistema não encontrou melhoria que caiba nas regras." : "";
  });
  const liberar = () => agir(async () => {
    await chamar("melhorias", { acao: "liberar", habilidade_id: rec!.id, opcoes: rec!.marcadas });
    setRec(null);
    return "Opções liberadas. O jogador escolhe uma.";
  });

  if (!habs) return <p className="mudo">Abrindo as habilidades…</p>;
  return (
    <>
      <p className="mudo">O sistema recomenda só o que cabe nas regras (teto do tier seguinte e mínimos de mana e recarga). Você escolhe quais opções o jogador verá.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {msg && <p className="aviso" role="status">{msg}</p>}
      {habs.length === 0 ? <p className="vazio">Esta ficha ainda não tem habilidades. Use a aba Nova habilidade.</p> : (
        <ul className="livro">
          {habs.map((h) => {
            const p = progressoDaHabilidade(h);
            const vagas = vagasDeMelhoria(h);
            return (
              <li key={h.id} className="habilidade">
                <div className="topo-hab"><strong>{h.nome ?? "Habilidade"}</strong><span className="chip">Nível {h.nivel}</span></div>
                <small className="mudo">{p.maximo ? "Nível máximo." : `Marcas ${p.marcas} de ${p.necessario}.`} {h.upgrades.length > 0 ? `Melhorias: ${h.upgrades.map(rotuloUpgrade).join(", ")}.` : "Nenhuma melhoria ainda."}</small>
                <div className="duplo">
                  <button className="secundario" disabled={p.maximo} onClick={() => estudar(h)}>Estudar (1 hora)</button>
                  <button className="secundario" disabled={vagas <= 0} onClick={() => recomendar(h)}>{vagas > 0 ? `Recomendar melhorias (${vagas})` : "Sem melhoria a liberar"}</button>
                </div>
                {rec?.id === h.id && rec.opcoes.length > 0 && (
                  <>
                    <div className="escolha">
                      {rec.opcoes.map((o) => (
                        <button key={o.id} className="opcao" aria-pressed={rec.marcadas.includes(o.id)}
                          onClick={() => setRec({ ...rec, marcadas: rec.marcadas.includes(o.id) ? rec.marcadas.filter((x) => x !== o.id) : [...rec.marcadas, o.id] })}>
                          <strong>{o.rotulo}</strong><small>{previaEmTexto(o.previa)}</small>
                        </button>
                      ))}
                    </div>
                    <button className="primario" disabled={rec.marcadas.length === 0} onClick={liberar}>Liberar {rec.marcadas.length} {rec.marcadas.length === 1 ? "opção" : "opções"} ao jogador</button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Construtor por termos: monta a habilidade com o motor de regras e a envia ao jogador como oferta. */
export function Construtor({ campanha, ficha }: { campanha: CampanhaResumo; ficha: Personagem }) {
  const [valor, setValor] = useState<ValorHabilidade>(HABILIDADE_VAZIA);
  const [nome, setNome] = useState("");
  const [motivo, setMotivo] = useState("");
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const comp = compilarValor(valor, ficha.andar_atual);
  const nomeFinal = nome.trim() || nomeSugerido(valor.termos);

  async function enviar() {
    setErro("");
    setMsg("");
    const linha = ofertaDeHabilidade(campanha.id, ficha.id, { nome: nomeFinal, termos: valor.termos, tier: valor.tier, andarCriacao: ficha.andar_atual, intensidade: valor.intensidade, recarga: valor.recarga === "" ? undefined : Number(valor.recarga) }, motivo);
    const { error } = await supabase.from("ofertas").insert(linha);
    if (error) return setErro(error.message);
    setMsg(`Oferta enviada a ${ficha.nome}. Ela aparece na aba Habilidades do jogador.`);
    setValor(HABILIDADE_VAZIA);
    setNome("");
    setMotivo("");
  }

  return (
    <>
      <p className="mudo">Escolha os termos. A habilidade é calculada na hora pelo mesmo motor que o servidor usa no combate.</p>
      <SeletorDeTermos valor={valor} aoMudar={setValor} andarCriacao={ficha.andar_atual} />
      <div className="formulario">
        <label>Nome da habilidade<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={nomeSugerido(valor.termos) || "Escolha a forma primeiro"} /></label>
        <label>Motivo narrativo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por que o personagem aprende isto" /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="primario" disabled={!comp?.valida || !nomeFinal || !motivo.trim()} onClick={enviar}>Enviar a {ficha.nome}</button>
      </div>
      {msg && <p className="aviso" role="status">{msg}</p>}
    </>
  );
}

/** Aba de especializações da ficha, separada por atributo. */
export function EspecializacoesDoMestre({ ficha, aoMudar }: { ficha: Personagem; aoMudar: () => void }) {
  const vazio: FormEspecializacao = { nome: "", largura: "dominio", atributo: "MAN", grau: "2", pai: "", tags: "" };
  const [f, setF] = useState<FormEspecializacao>(vazio);
  const [erros, setErros] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [forcar, setForcar] = useState(false);
  const lista = ficha.especializacoes ?? [];
  const pais = lista.filter((e) => (f.largura === "foco" ? e.largura === "especializacao" : e.largura === "dominio") && e.atributo === f.atributo);

  async function adicionar() {
    setErros([]);
    setMsg("");
    const r = montarEspecializacao(f);
    if (r.erros.length > 0) return setErros(r.erros);
    try {
      const resp = await chamar<{ avisos: string[]; pontosLivres: number }>("especializacoes", { acao: "adicionar", personagem_id: ficha.id, especializacao: r.especializacao, forcar });
      setMsg(`Adicionada. Pontos de especialização livres: ${resp.pontosLivres}.${resp.avisos.length > 0 ? ` Avisos: ${resp.avisos.join(" ")}` : ""}`);
      setF(vazio);
      aoMudar();
    } catch (e) {
      setErros([mensagemDe(e)]);
    }
  }
  async function remover(id: string) {
    setErros([]);
    try { await chamar("especializacoes", { acao: "remover", personagem_id: ficha.id, id }); aoMudar(); }
    catch (e) { setErros([mensagemDe(e)]); }
  }

  return (
    <>
      {agruparEspecializacoes(lista).map((g) => (
        <div key={g.atributo} className="grupo">
          <h4>{g.nome}</h4>
          <ul className="livro">
            {g.itens.map((e) => (
              <li key={e.id} className="linha-atributo estatica">
                <span className="info"><strong>{textoDaEspecializacao(e)}</strong><small>{(e.tags ?? []).join(", ") || "Sem marcas de contexto"}</small></span>
                <button className="secundario" onClick={() => remover(e.id)}>Remover</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {lista.length === 0 && <p className="mudo">Nenhuma especialização nesta ficha.</p>}

      <h3>Adicionar</h3>
      <div className="formulario">
        <label>Nome<input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Arco curto montado" /></label>
        <div className="duplo">
          <label>Atributo<select value={f.atributo} onChange={(e) => setF({ ...f, atributo: e.target.value as Atributo, pai: "" })}>{ATRIBUTOS_INFO.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
          <label>Largura<select value={f.largura} onChange={(e) => setF({ ...f, largura: e.target.value as Largura, pai: "", grau: e.target.value === "dominio" ? "2" : e.target.value === "especializacao" ? "4" : "6" })}>
            {(Object.keys(ROTULO_LARGURA) as Largura[]).map((l) => <option key={l} value={l}>{ROTULO_LARGURA[l]}</option>)}
          </select></label>
          <label>Grau<select value={f.grau} onChange={(e) => setF({ ...f, grau: e.target.value })}><option value="2">+2</option><option value="4">+4</option><option value="6">+6</option></select></label>
        </div>
        {f.largura !== "dominio" && (
          <label>
            {f.largura === "foco" ? "Especialização pai" : "Domínio pai"}
            <select value={f.pai} onChange={(e) => setF({ ...f, pai: e.target.value })}>
              <option value="">Escolha</option>
              {pais.map((p) => <option key={p.id} value={p.id}>{p.nome ?? p.id}</option>)}
            </select>
          </label>
        )}
        <label>Marcas de contexto, separadas por vírgula<input value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} placeholder="arma, arco" /></label>
        <label className="marcar"><input type="checkbox" checked={forcar} onChange={(e) => setForcar(e.target.checked)} /> Ignorar o limite de pontos e de nível</label>
        {erros.map((e) => <p key={e} className="erro" role="alert">{e}</p>)}
        <button className="primario" onClick={adicionar}>Adicionar à ficha</button>
      </div>
      {msg && <p className="aviso" role="status">{msg}</p>}
    </>
  );
}

/** Proposta de troca de classe: o mestre cria, o jogador aceita ou recusa. */
export function ClasseDoMestre({ campanha, ficha }: { campanha: CampanhaResumo; ficha: Personagem }) {
  const [classes, setClasses] = useState<Array<{ chave: string; nome: string }>>([]);
  const [chave, setChave] = useState("");
  const [motivo, setMotivo] = useState("");
  const [faltando, setFaltando] = useState<string[] | null>(null);
  const [pendente, setPendente] = useState<OfertaLinha | null>(null);
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    supabase.from("biblioteca").select("chave, nome").eq("campanha_id", campanha.id).eq("tipo", "classe").order("nome").then(({ data }) => setClasses((data ?? []) as Array<{ chave: string; nome: string }>));
    supabase.from("ofertas").select("*").eq("personagem_id", ficha.id).eq("tipo", "classe").eq("estado", "pendente").then(({ data }) => setPendente(((data ?? [])[0] as OfertaLinha | undefined) ?? null));
  }, [campanha.id, ficha.id, msg]);

  async function avaliar() {
    setErro("");
    try {
      const r = await chamar<{ ok: boolean; faltando: Array<{ motivo: string }> }>("classes", { acao: "avaliar", personagem_id: ficha.id, classe: chave });
      setFaltando(r.faltando.map((f) => f.motivo));
    } catch (e) { setErro(mensagemDe(e)); }
  }
  async function ofertar() {
    setErro("");
    setMsg("");
    try {
      const r = await chamar<{ classe: string; requisitosPendentes: string[] }>("classes", { acao: "ofertar", personagem_id: ficha.id, classe: chave, motivo });
      setMsg(`Proposta enviada: ${r.classe}.${r.requisitosPendentes.length > 0 ? " Requisitos ainda pendentes (só informativos)." : ""}`);
      setMotivo("");
      setFaltando(null);
    } catch (e) { setErro(mensagemDe(e)); }
  }

  return (
    <>
      <p className="mudo">Você cria as classes na biblioteca e as propõe. Os requisitos são só um aviso: quem decide é você, e o jogador pode recusar.</p>
      {pendente && <p className="aviso">Já existe uma proposta aguardando resposta: {pendente.conteudo.nome}.</p>}
      {classes.length === 0 ? <p className="vazio">Nenhuma classe na biblioteca desta campanha ainda.</p> : (
        <div className="formulario">
          <label>Classe<select value={chave} onChange={(e) => { setChave(e.target.value); setFaltando(null); }}><option value="">Escolha</option>{classes.map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}</select></label>
          {chave && <button className="secundario" onClick={avaliar}>Ver requisitos</button>}
          {faltando && (faltando.length === 0 ? <p className="aviso">A ficha cumpre todos os requisitos.</p> : <ul className="lista-simples">{faltando.map((f) => <li key={f}>{f}</li>)}</ul>)}
          <label>Motivo narrativo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="O que no jogo justifica a proposta" /></label>
          {erro && <p className="erro" role="alert">{erro}</p>}
          <button className="primario" disabled={!chave || !motivo.trim()} onClick={ofertar}>Enviar proposta a {ficha.nome}</button>
        </div>
      )}
      {msg && <p className="aviso" role="status">{msg}</p>}
    </>
  );
}
