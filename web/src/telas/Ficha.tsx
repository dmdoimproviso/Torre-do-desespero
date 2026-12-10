import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, Personagem, Rolagem } from "../api";
import { ATRIBUTOS_INFO } from "../atributos";
import { mod, statusDerivados } from "../regras/index.js";
import type { Atributo, Atributos } from "../regras/index.js";
import Distribuicao from "./Distribuicao";

interface Dados {
  pj: Personagem | null;
  rolagem: Rolagem | null;
  emMorte: boolean;
}

const sinal = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export default function Ficha({ campanha }: { campanha: CampanhaResumo }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user!.id;
    const { data: pjs, error } = await supabase.from("personagens").select("*").eq("campanha_id", campanha.id).eq("dono_id", uid).eq("tipo", "pj");
    if (error) return setErro(error.message);
    const pj = ((pjs ?? [])[0] ?? null) as Personagem | null;
    let rolagem: Rolagem | null = null;
    if (pj && !pj.atributos_confirmados) {
      const { data } = await supabase.from("rolagens_iniciais").select("*").eq("personagem_id", pj.id).eq("usada", false).maybeSingle();
      rolagem = (data as Rolagem | null) ?? null;
    }
    let emMorte = false;
    if (!pj) {
      const { data } = await supabase.from("personagens_publicos").select("estado").eq("campanha_id", campanha.id).eq("dono_id", uid);
      emMorte = (data ?? []).some((p: { estado: string }) => p.estado === "morte_verdadeira");
    }
    setDados({ pj, rolagem, emMorte });
  }, [campanha.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (!dados) return <p className="mudo">Abrindo sua ficha…</p>;
  if (dados.emMorte) {
    return (
      <section className="vazio">
        <h2>Seu personagem caiu</h2>
        <p>A ficha passou para o mestre. Ele definirá as condições para o seu retorno; enquanto isso, fale com ele sobre o próximo passo.</p>
      </section>
    );
  }
  if (!dados.pj) return <CriarFicha campanhaId={campanha.id} aoCriar={carregar} />;
  if (!dados.pj.atributos_confirmados && dados.rolagem) return <Distribuicao rolagem={dados.rolagem} nome={dados.pj.nome} aoConfirmar={carregar} />;
  return <FichaPronta pj={dados.pj} aoMudar={carregar} />;
}

function CriarFicha({ campanhaId, aoCriar }: { campanhaId: string; aoCriar: () => void }) {
  const [nome, setNome] = useState("");
  const [idade, setIdade] = useState("");
  const [altura, setAltura] = useState("1.70");
  const [peso, setPeso] = useState("70");
  const [historia, setHistoria] = useState("");
  const [opcoes, setOpcoes] = useState<Array<{ chave: string; nome: string; tipo: string }>>([]);
  const [classe, setClasse] = useState("");
  const [raca, setRaca] = useState("");
  const [nucleo, setNucleo] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    supabase.from("biblioteca").select("chave, nome, tipo").eq("campanha_id", campanhaId).in("tipo", ["classe", "raca", "nucleo"]).order("nome")
      .then(({ data }) => setOpcoes((data ?? []) as Array<{ chave: string; nome: string; tipo: string }>));
  }, [campanhaId]);
  const de = (tipo: string) => opcoes.filter((o) => o.tipo === tipo);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setOcupado(true);
    try {
      await chamar("criar-personagem", {
        acao: "criar", campanha_id: campanhaId, nome, idade: idade ? Number(idade) : undefined,
        altura_m: Number(altura), peso_kg: Number(peso), historia,
        fontes: { classe: classe || undefined, raca: raca || undefined, nucleos: nucleo ? [nucleo] : [] },
      });
      aoCriar();
    } catch (x) {
      setErro(mensagemDe(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section>
      <h2>Crie seu personagem</h2>
      <p className="mudo">Primeiro os dados pessoais. Ao criar a ficha, os dados dos atributos são rolados e você escolhe onde cada valor vai.</p>
      <form onSubmit={enviar} className="formulario">
        <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} required /></label>
        <div className="duplo">
          <label>Idade<input inputMode="numeric" value={idade} onChange={(e) => setIdade(e.target.value)} /></label>
          <label>Altura (m)<input inputMode="decimal" value={altura} onChange={(e) => setAltura(e.target.value)} required /></label>
          <label>Peso (kg)<input inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} required /></label>
        </div>
        {de("classe").length > 0 && <label>Classe<select value={classe} onChange={(e) => setClasse(e.target.value)}><option value="">Decidir depois</option>{de("classe").map((o) => <option key={o.chave} value={o.chave}>{o.nome}</option>)}</select></label>}
        {de("raca").length > 0 && <label>Raça<select value={raca} onChange={(e) => setRaca(e.target.value)}><option value="">Nenhuma</option>{de("raca").map((o) => <option key={o.chave} value={o.chave}>{o.nome}</option>)}</select></label>}
        {de("nucleo").length > 0 && <label>Núcleo mágico<select value={nucleo} onChange={(e) => setNucleo(e.target.value)}><option value="">Nenhum</option>{de("nucleo").map((o) => <option key={o.chave} value={o.chave}>{o.nome}</option>)}</select></label>}
        <label>História<textarea rows={4} value={historia} onChange={(e) => setHistoria(e.target.value)} /></label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="primario" disabled={ocupado}>Criar ficha e rolar os dados</button>
      </form>
    </section>
  );
}

function FichaPronta({ pj, aoMudar }: { pj: Personagem; aoMudar: () => void }) {
  const atributos = pj.atributos as Atributos;
  const s = statusDerivados({ atributos, pesoKg: pj.peso_kg ?? 70, andar: pj.andar_atual });
  const [gasto, setGasto] = useState<Partial<Record<Atributo, number>>>({});
  const [erro, setErro] = useState("");
  const usados = Object.values(gasto).reduce((a, b) => a + (b ?? 0), 0);
  const livres = pj.pontos_atributo_pendentes - usados;

  async function aplicar() {
    setErro("");
    try {
      await chamar("atributos", { acao: "gastar", personagem_id: pj.id, distribuicao: gasto });
      setGasto({});
      aoMudar();
    } catch (x) {
      setErro(mensagemDe(x));
    }
  }

  return (
    <section className="ficha">
      <h2 className="nome-personagem">{pj.nome}</h2>
      <p className="mudo">Nível {pj.nivel}, andar {pj.andar_atual}, {pj.moedas} moedas</p>
      <div className="barras">
        <Barra rotulo="Vida" atual={pj.vida_atual} max={Math.max(s.vidaMax, pj.vida_atual)} cor="vida" />
        <Barra rotulo="Mana" atual={pj.mana_atual} max={Math.max(s.manaMax, pj.mana_atual)} cor="mana" />
      </div>

      {pj.pontos_atributo_pendentes > 0 && (
        <p className="aviso" role="status">Você tem {livres} de {pj.pontos_atributo_pendentes} pontos de atributo para distribuir.</p>
      )}
      <ul className="livro">
        {ATRIBUTOS_INFO.map((a) => {
          const extra = gasto[a.id] ?? 0;
          return (
            <li key={a.id} className="linha-atributo estatica">
              <span className="info"><strong>{a.nome}</strong><small>{a.descricao}</small></span>
              <span className="valores">
                <span className="valor">{atributos[a.id] + extra}</span>
                <span className="mod" title={`Modificador no andar ${pj.andar_atual}`}>{sinal(mod(atributos[a.id] + extra, pj.andar_atual))}</span>
              </span>
              {pj.pontos_atributo_pendentes > 0 && (
                <button className="mais" aria-label={`Somar 1 ponto em ${a.nome}`} disabled={livres <= 0} onClick={() => setGasto({ ...gasto, [a.id]: extra + 1 })}>+</button>
              )}
            </li>
          );
        })}
      </ul>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {usados > 0 && (
        <div className="duplo">
          <button className="secundario" onClick={() => setGasto({})}>Desfazer escolha</button>
          <button className="primario" onClick={aplicar}>Aplicar {usados} {usados === 1 ? "ponto" : "pontos"}</button>
        </div>
      )}
    </section>
  );
}

function Barra({ rotulo, atual, max, cor }: { rotulo: string; atual: number; max: number; cor: "vida" | "mana" }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (atual / max) * 100)) : 0;
  return (
    <div className="barra" role="img" aria-label={`${rotulo}: ${atual} de ${max}`}>
      <span className="rotulo">{rotulo}</span>
      <span className="trilho"><span className={`enchimento ${cor}`} style={{ width: `${pct}%` }} /></span>
      <span className="numero">{atual}</span>
    </div>
  );
}
