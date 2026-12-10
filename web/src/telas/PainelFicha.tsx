import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, Personagem } from "../api";
import { ATRIBUTOS_INFO } from "../atributos";
import { PENALIDADES_VAZIAS, diferencaDeAtributos, horasParaSegundos, montarCorpoDePenalidades, resumoDaAlteracao, sinal } from "../mestre";
import type { AlteracaoHistorico, FormPenalidades } from "../mestre";
import type { Atributo } from "../regras/index.js";
import ItensDoMestre from "./PainelItens";
import { ClasseDoMestre, Construtor, EspecializacoesDoMestre, HabilidadesDoMestre } from "./PainelProgressao";

type Aba = "pontos" | "itens" | "habs" | "nova" | "espec" | "classe" | "mods" | "penal" | "hist";
const ABAS: Array<[Aba, string]> = [["pontos", "Pontos"], ["itens", "Itens"], ["habs", "Habilidades"], ["nova", "Nova habilidade"], ["espec", "Especializações"], ["classe", "Classe"], ["mods", "Modificadores"], ["penal", "Penalidades"], ["hist", "Histórico"]];

/** Ferramentas do mestre para uma ficha: pontos, modificadores, penalidades e histórico com desfazer. */
export default function PainelFicha({ campanha, fichaId, aoVoltar }: { campanha: CampanhaResumo; fichaId: string; aoVoltar: () => void }) {
  const [aba, setAba] = useState<Aba>("pontos");
  const [ficha, setFicha] = useState<Personagem | null>(null);

  const recarregar = useCallback(async () => {
    const { data } = await supabase.from("personagens").select("*").eq("id", fichaId).single();
    setFicha(data as Personagem | null);
  }, [fichaId]);
  useEffect(() => { void recarregar(); }, [recarregar]);

  if (!ficha) return <p className="mudo">Abrindo a ficha…</p>;
  return (
    <section>
      <button className="link" onClick={aoVoltar}>Voltar às fichas</button>
      <h3 className="sem-margem">{ficha.nome}</h3>
      <p className="mudo pequeno">Andar {ficha.andar_atual}, {ficha.moedas} moedas, {ficha.pontos_atributo_pendentes} ponto(s) de atributo à espera.</p>
      <nav className="sub-abas" aria-label="Ferramentas da ficha">
        {ABAS.map(([id, nome]) => <button key={id} aria-current={aba === id ? "page" : undefined} onClick={() => setAba(id)}>{nome}</button>)}
      </nav>
      {aba === "pontos" && <Pontos ficha={ficha} aoMudar={recarregar} />}
      {aba === "itens" && <ItensDoMestre campanha={campanha} ficha={ficha} />}
      {aba === "habs" && <HabilidadesDoMestre ficha={ficha} />}
      {aba === "nova" && <Construtor campanha={campanha} ficha={ficha} />}
      {aba === "espec" && <EspecializacoesDoMestre ficha={ficha} aoMudar={recarregar} />}
      {aba === "classe" && <ClasseDoMestre campanha={campanha} ficha={ficha} />}
      {aba === "mods" && <Modificadores campanha={campanha} ficha={ficha} aoMudar={recarregar} />}
      {aba === "penal" && <Penalidades ficha={ficha} aoMudar={recarregar} />}
      {aba === "hist" && <Historico ficha={ficha} aoMudar={recarregar} />}
    </section>
  );
}

function Pontos({ ficha, aoMudar }: { ficha: Personagem; aoMudar: () => void }) {
  const [pontos, setPontos] = useState("");
  const [msg, setMsg] = useState("");
  async function enviar() {
    setMsg("");
    try {
      const r = await chamar<{ disponiveis: number }>("atributos", { acao: "conceder", personagem_id: ficha.id, pontos: Number(pontos) });
      setMsg(`Enviado. ${ficha.nome} tem ${r.disponiveis} ponto(s) para distribuir.`);
      setPontos("");
      aoMudar();
    } catch (e) {
      setMsg(mensagemDe(e));
    }
  }
  return (
    <>
      <p className="mudo">O jogador vê um botão à frente de cada atributo e distribui os pontos como quiser.</p>
      <div className="enviar">
        <input aria-label="Pontos de atributo" inputMode="numeric" placeholder="Pontos" value={pontos} onChange={(e) => setPontos(e.target.value)} />
        <button className="primario" disabled={!Number(pontos)} onClick={enviar}>Enviar pontos</button>
      </div>
      {msg && <p className="aviso" role="status">{msg}</p>}
    </>
  );
}

const efeitosEmTexto = (efeitos: Array<{ atributo: string; valor: number }>): string => efeitos.map((e) => `${e.atributo} ${sinal(e.valor)}`).join(", ");

function Modificadores({ campanha, ficha, aoMudar }: { campanha: CampanhaResumo; ficha: Personagem; aoMudar: () => void }) {
  const [regras, setRegras] = useState<Array<{ chave: string; nome: string }>>([]);
  const [regra, setRegra] = useState("");
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState("buff");
  const [efeitos, setEfeitos] = useState<Array<{ atributo: Atributo; valor: string }>>([{ atributo: "FOR", valor: "" }]);
  const [horas, setHoras] = useState("");
  const [resultado, setResultado] = useState<string[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    supabase.from("biblioteca").select("chave, nome").eq("campanha_id", campanha.id).eq("tipo", "modificador").order("nome")
      .then(({ data }) => setRegras((data ?? []) as Array<{ chave: string; nome: string }>));
  }, [campanha.id]);

  async function aplicar() {
    setErro("");
    setResultado(null);
    const corpo: Record<string, unknown> = { acao: "aplicar", personagem_id: ficha.id, duracao_s: horasParaSegundos(horas) };
    if (regra) corpo.regra = regra;
    else {
      corpo.nome = nome;
      corpo.tipo = tipo;
      corpo.efeitos = efeitos.filter((e) => Number(e.valor)).map((e) => ({ atributo: e.atributo, valor: Number(e.valor) }));
    }
    try {
      const r = await chamar<{ antes: { atributosEfetivos: Record<string, number> }; depois: { atributosEfetivos: Record<string, number> } }>("modificadores", corpo);
      const d = diferencaDeAtributos(r.antes.atributosEfetivos, r.depois.atributosEfetivos);
      setResultado(d.map((x) => `${x.atributo} ${x.antes} → ${x.depois}`));
      setNome("");
      setEfeitos([{ atributo: "FOR", valor: "" }]);
      setHoras("");
      setRegra("");
      aoMudar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  async function remover(id: string) {
    setErro("");
    try {
      await chamar("modificadores", { acao: "remover", personagem_id: ficha.id, id });
      aoMudar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  return (
    <>
      <h3>Em vigor</h3>
      {(ficha.modificadores ?? []).length === 0 ? <p className="mudo">Nenhum modificador ativo.</p> : (
        <ul className="livro">
          {ficha.modificadores.map((m) => (
            <li key={m.id} className="linha-atributo estatica">
              <span className="info"><strong>{m.nome}</strong><small>{efeitosEmTexto(m.efeitos)}{m.ate_s ? ", com prazo no relógio" : ", até ser removido"}</small></span>
              <button className="secundario" onClick={() => remover(m.id)}>Remover</button>
            </li>
          ))}
        </ul>
      )}

      <h3>Aplicar novo</h3>
      <div className="formulario">
        {regras.length > 0 && (
          <label>
            Regra da biblioteca
            <select value={regra} onChange={(e) => setRegra(e.target.value)}>
              <option value="">Criar um modificador novo</option>
              {regras.map((r) => <option key={r.chave} value={r.chave}>{r.nome}</option>)}
            </select>
          </label>
        )}
        {!regra && (
          <>
            <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Bênção, Veneno, Maldição" /></label>
            <label>
              Tipo
              <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                <option value="buff">Buff</option>
                <option value="debuff">Debuff</option>
                <option value="regra">Regra do mestre</option>
              </select>
            </label>
            {efeitos.map((e, i) => (
              <div key={i} className="duplo">
                <label>
                  Atributo
                  <select value={e.atributo} onChange={(x) => setEfeitos(efeitos.map((y, j) => (j === i ? { ...y, atributo: x.target.value as Atributo } : y)))}>
                    {ATRIBUTOS_INFO.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                  </select>
                </label>
                <label>Valor (ex.: 4 ou −3)<input inputMode="numeric" value={e.valor} onChange={(x) => setEfeitos(efeitos.map((y, j) => (j === i ? { ...y, valor: x.target.value.replace("−", "-") } : y)))} /></label>
              </div>
            ))}
            {efeitos.length < 3 && <button className="link" onClick={() => setEfeitos([...efeitos, { atributo: "RES", valor: "" }])}>Somar outro atributo</button>}
          </>
        )}
        <label>Duração em horas do relógio (vazio: até remover)<input inputMode="decimal" value={horas} onChange={(e) => setHoras(e.target.value)} /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="primario" disabled={!regra && (!nome.trim() || !efeitos.some((e) => Number(e.valor)))} onClick={aplicar}>Aplicar</button>
      </div>
      {resultado && <p className="aviso" role="status">{resultado.length > 0 ? `Atributos efetivos: ${resultado.join(", ")}.` : "Aplicado."}</p>}
    </>
  );
}

interface Sugestao {
  mortes: number;
  sugestao: { traco: string; perdaRecursosMax: number; perdaEquipamento: boolean; bloqueioHabilidade: boolean };
  candidatos: {
    moedas: number;
    itensEquipados: Array<{ id: string; nome: string; slot: string | null }>;
    itensDaMochila: Array<{ id: string; nome: string; quantidade: number }>;
    habilidades: Array<{ id: string; nome: string; bloqueada: boolean }>;
  };
}

function Penalidades({ ficha, aoMudar }: { ficha: Personagem; aoMudar: () => void }) {
  const [sug, setSug] = useState<Sugestao | null>(null);
  const [f, setF] = useState<FormPenalidades>(PENALIDADES_VAZIAS);
  const [erros, setErros] = useState<string[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [feito, setFeito] = useState("");

  const carregar = useCallback(async () => {
    try { setSug(await chamar<Sugestao>("penalidades", { acao: "sugerir", personagem_id: ficha.id })); }
    catch (e) { setErros([mensagemDe(e)]); }
  }, [ficha.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  const campo = (k: keyof FormPenalidades, v: string) => setF({ ...f, [k]: v });
  const alternar = (id: string) => setF({ ...f, itens: f.itens.includes(id) ? f.itens.filter((x) => x !== id) : [...f.itens, id] });

  async function aplicar() {
    setErros([]);
    setAvisos([]);
    setFeito("");
    const { corpo, erros: e } = montarCorpoDePenalidades(f);
    if (e.length > 0) return setErros(e);
    try {
      const r = await chamar<{ avisos: string[] }>("penalidades", { acao: "aplicar", personagem_id: ficha.id, ...corpo });
      setAvisos(r.avisos ?? []);
      setFeito("Penalidades aplicadas. O que se perdeu ficou como espólio no local da morte.");
      setF(PENALIDADES_VAZIAS);
      aoMudar();
      await carregar();
    } catch (x) {
      setErros([mensagemDe(x)]);
    }
  }

  return (
    <>
      {sug && (
        <p className="mudo">
          {sug.mortes} {sug.mortes === 1 ? "morte" : "mortes"}. A tabela sugere traço {sug.sugestao.traco === "leve" ? "leve" : "normal"}
          {sug.sugestao.perdaRecursosMax > 0 ? `, perda de até ${sug.sugestao.perdaRecursosMax * 100}% dos recursos` : ""}
          {sug.sugestao.perdaEquipamento ? ", perda de um equipamento" : ""}
          {sug.sugestao.bloqueioHabilidade ? " e bloqueio de uma habilidade" : ""}. É só uma sugestão: aplique o que decidir.
        </p>
      )}
      <div className="formulario">
        <label>Desespero a somar (1 a 100)<input inputMode="numeric" value={f.desespero} onChange={(e) => campo("desespero", e.target.value)} /></label>
        <label>Traço (psicológico ou somático)<input value={f.tracoNome} onChange={(e) => campo("tracoNome", e.target.value)} placeholder="Medo do escuro, tremor nas mãos" /></label>
        {f.tracoNome.trim() && (
          <>
            <label>Descrição do traço<textarea rows={2} value={f.tracoDescricao} onChange={(e) => campo("tracoDescricao", e.target.value)} /></label>
            <div className="duplo">
              <label>
                Altera o atributo
                <select value={f.tracoAtributo} onChange={(e) => campo("tracoAtributo", e.target.value)}>
                  <option value="">Nenhum</option>
                  {ATRIBUTOS_INFO.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </select>
              </label>
              <label>Valor<input inputMode="numeric" value={f.tracoValor} onChange={(e) => campo("tracoValor", e.target.value.replace("−", "-"))} /></label>
            </div>
          </>
        )}
        <label>
          Moedas perdidas{sug ? ` (tem ${sug.candidatos.moedas})` : ""}
          <input inputMode="numeric" value={f.moedas} onChange={(e) => campo("moedas", e.target.value)} />
        </label>
        {sug && (sug.candidatos.itensEquipados.length + sug.candidatos.itensDaMochila.length) > 0 && (
          <fieldset className="escolha-itens">
            <legend>Itens que ficam no local da morte</legend>
            <div className="escolha">
              {[...sug.candidatos.itensEquipados.map((i) => ({ id: i.id, texto: `${i.nome} (equipado)` })), ...sug.candidatos.itensDaMochila.map((i) => ({ id: i.id, texto: `${i.nome}${i.quantidade > 1 ? ` ×${i.quantidade}` : ""}` }))].map((i) => (
                <button key={i.id} type="button" className="chip" aria-pressed={f.itens.includes(i.id)} onClick={() => alternar(i.id)}>{i.texto}</button>
              ))}
            </div>
          </fieldset>
        )}
        {sug && sug.candidatos.habilidades.length > 0 && (
          <>
            <label>
              Bloquear habilidade
              <select value={f.habilidade} onChange={(e) => campo("habilidade", e.target.value)}>
                <option value="">Nenhuma</option>
                {sug.candidatos.habilidades.filter((h) => !h.bloqueada).map((h) => <option key={h.id} value={h.id}>{h.nome}</option>)}
              </select>
            </label>
            {f.habilidade && <label>O que desbloqueia (objetivo, ritual ou treino)<input value={f.habilidadeAte} onChange={(e) => campo("habilidadeAte", e.target.value)} /></label>}
          </>
        )}
        {erros.map((e) => <p key={e} className="erro" role="alert">{e}</p>)}
        <button className="primario" onClick={aplicar}>Aplicar penalidades</button>
      </div>
      {feito && <p className="aviso" role="status">{feito}</p>}
      {avisos.map((a) => <p key={a} className="aviso" role="status">{a}</p>)}
    </>
  );
}

interface EntradaHist extends AlteracaoHistorico {
  revertido: boolean;
}

function Historico({ ficha, aoMudar }: { ficha: Personagem; aoMudar: () => void }) {
  const [lista, setLista] = useState<EntradaHist[] | null>(null);
  const [erro, setErro] = useState("");
  const [conflito, setConflito] = useState<{ id: number | string; msg: string } | null>(null);

  const carregar = useCallback(async () => {
    try { setLista(await chamar<EntradaHist[]>("desfazer", { acao: "historico", personagem_id: ficha.id, limite: 30 })); }
    catch (e) { setErro(mensagemDe(e)); }
  }, [ficha.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  async function desfazer(id: number | string, forcar = false) {
    setErro("");
    setConflito(null);
    try {
      await chamar("desfazer", { acao: "desfazer", evento_id: id, forcar });
      aoMudar();
      await carregar();
    } catch (e) {
      const msg = mensagemDe(e);
      if (!forcar && (msg.includes("mudaram depois") || msg.includes("mudou depois"))) setConflito({ id, msg });
      else setErro(msg);
    }
  }

  if (!lista) return erro ? <p className="erro" role="alert">{erro}</p> : <p className="mudo">Abrindo o histórico…</p>;
  return (
    <>
      <p className="mudo">Cada mudança da ficha e dos itens fica registrada. Desfazer devolve o valor anterior.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {conflito && (
        <div className="aviso" role="alert">
          <p>{conflito.msg}</p>
          <button className="secundario" onClick={() => desfazer(conflito.id, true)}>Desfazer mesmo assim</button>
        </div>
      )}
      {lista.length === 0 ? <p className="mudo">Nenhuma alteração registrada.</p> : (
        <ul className="livro">
          {lista.map((e) => (
            <li key={e.id} className={`linha-atributo estatica ${e.revertido ? "morto" : ""}`}>
              <span className="info"><strong>{resumoDaAlteracao(e)}</strong>{e.revertido && <small>Já desfeita</small>}</span>
              {!e.revertido && <button className="secundario" onClick={() => desfazer(e.id)}>Desfazer</button>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
