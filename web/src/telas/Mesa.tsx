import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo } from "../api";
import { linhasDeMods } from "../mestre";
import type { ModsPorAtributo } from "../mestre";
import PainelFicha from "./PainelFicha";

interface FichaMesa {
  id: string;
  nome: string;
  atributos_confirmados: boolean;
  pontos_atributo_pendentes: number;
  andar_atual: number;
}

interface ResultadoAndar {
  andar: number;
  personagens: Array<{ id: string; nome: string; de: number; para: number; mods: ModsPorAtributo }>;
}

/** Painel do mestre: convite, mudança de andar e as ferramentas de cada ficha. */
export default function Mesa({ campanha, aoMudarAndar }: { campanha: CampanhaResumo; aoMudarAndar: (andar: number) => void }) {
  const [fichas, setFichas] = useState<FichaMesa[] | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [msg, setMsg] = useState("");

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from("personagens").select("id, nome, atributos_confirmados, pontos_atributo_pendentes, andar_atual")
      .eq("campanha_id", campanha.id).eq("tipo", "pj").order("nome");
    if (error) setMsg(error.message);
    else setFichas((data ?? []) as FichaMesa[]);
  }, [campanha.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  if (aberta) return <PainelFicha campanha={campanha} fichaId={aberta} aoVoltar={() => { setAberta(null); void carregar(); }} />;

  return (
    <section>
      <h2>Mesa</h2>
      <p className="mudo">Código de convite dos jogadores</p>
      <p className="convite">
        <code>{campanha.codigo_convite}</code>
        <button className="secundario" onClick={async () => { await navigator.clipboard.writeText(campanha.codigo_convite); setCopiado(true); }}>
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </p>

      <MudarAndar campanha={campanha} fichas={fichas ?? []} aoMudar={(a) => { aoMudarAndar(a); void carregar(); }} />

      <h3>Fichas</h3>
      {fichas === null ? (
        <p className="mudo">Carregando as fichas…</p>
      ) : fichas.length === 0 ? (
        <p className="vazio">Ninguém criou ficha ainda. Envie o código de convite aos jogadores.</p>
      ) : (
        <ul className="livro">
          {fichas.map((f) => (
            <li key={f.id} className="linha-atributo estatica">
              <span className="info">
                <strong>{f.nome}</strong>
                <small>{f.atributos_confirmados ? `Andar ${f.andar_atual}, ${f.pontos_atributo_pendentes} ponto(s) à espera` : "Ainda distribuindo os atributos"}</small>
              </span>
              {f.atributos_confirmados && <button className="secundario" onClick={() => setAberta(f.id)}>Abrir</button>}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="aviso" role="status">{msg}</p>}
    </section>
  );
}

function MudarAndar({ campanha, fichas, aoMudar }: { campanha: CampanhaResumo; fichas: FichaMesa[]; aoMudar: (andar: number) => void }) {
  const [andar, setAndar] = useState(String(campanha.andar_atual));
  const [todos, setTodos] = useState(true);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [resultado, setResultado] = useState<ResultadoAndar | null>(null);
  const [erro, setErro] = useState("");

  async function mudar() {
    setErro("");
    setResultado(null);
    try {
      const r = await chamar<ResultadoAndar>("andar", {
        campanha_id: campanha.id, andar: Number(andar), personagem_ids: todos ? undefined : escolhidos,
      });
      setResultado(r);
      if (todos) aoMudar(r.andar);
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }

  return (
    <>
      <h3>Andar</h3>
      <p className="mudo">Muda o número do andar do jogador. Os atributos continuam os mesmos, e o modificador de cada um passa a seguir as regras do andar.</p>
      <div className="formulario">
        <label>Novo andar<input inputMode="numeric" value={andar} onChange={(e) => setAndar(e.target.value)} /></label>
        <div className="escolha">
          <button type="button" className="chip" aria-pressed={todos} onClick={() => setTodos(true)}>Todos os jogadores</button>
          {fichas.filter((f) => f.atributos_confirmados).map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={!todos && escolhidos.includes(f.id)}
              onClick={() => { setTodos(false); setEscolhidos(escolhidos.includes(f.id) ? escolhidos.filter((x) => x !== f.id) : [...escolhidos, f.id]); }}>
              {f.nome}
            </button>
          ))}
        </div>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button className="primario" disabled={andar === "" || (!todos && escolhidos.length === 0)} onClick={mudar}>Mudar andar</button>
      </div>
      {resultado && resultado.personagens.map((p) => (
        <p key={p.id} className="aviso" role="status"><strong>{p.nome}</strong>, andar {p.de} → {p.para}. Modificadores: {linhasDeMods(p.mods).join(", ")}.</p>
      ))}
    </>
  );
}
