import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { mensagemDe, supabase } from "../api";
import type { CampanhaResumo, Papel } from "../api";

interface Linha {
  papel: Papel;
  campanhas: CampanhaResumo;
}

const PAPEL: Record<Papel, string> = { mestre: "Mestre", co_mestre: "Co-mestre", jogador: "Jogador", observador: "Observador" };

export default function Campanhas({ aoAbrir }: { aoAbrir: (c: CampanhaResumo, p: Papel) => void }) {
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [nova, setNova] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState("");

  async function carregar() {
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("membros")
      .select("papel, campanhas(id, nome, andar_atual, codigo_convite)")
      .eq("usuario_id", u.user!.id);
    if (error) setErro(error.message);
    else setLinhas((data ?? []) as unknown as Linha[]);
  }
  useEffect(() => { void carregar(); }, []);

  async function criar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("campanhas").insert({ nome: nova.trim(), dono_id: u.user!.id });
    if (error) return setErro(mensagemDe(error));
    setNova("");
    await carregar();
  }

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    const { error } = await supabase.rpc("entrar_na_campanha", { p_codigo: codigo });
    if (error) return setErro(error.message);
    setCodigo("");
    await carregar();
  }

  return (
    <main className="pagina">
      <header className="topo">
        <h1 className="marca pequena">Torre</h1>
        <button className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
      </header>
      <h2>Suas campanhas</h2>
      {linhas === null ? (
        <p className="mudo">Procurando suas campanhas…</p>
      ) : linhas.length === 0 ? (
        <p className="vazio">Você ainda não está em nenhuma campanha. Crie a sua ou entre com o código que o mestre enviou.</p>
      ) : (
        <ul className="lista-campanhas">
          {linhas.map((l) => (
            <li key={l.campanhas.id}>
              <button onClick={() => aoAbrir(l.campanhas, l.papel)}>
                <span className="nome">{l.campanhas.nome}</span>
                <span className="meta">{PAPEL[l.papel]}, andar {l.campanhas.andar_atual}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <form onSubmit={entrar} className="formulario em-linha">
        <label>
          Código de convite
          <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} maxLength={8} autoCapitalize="characters" required />
        </label>
        <button className="secundario">Entrar na campanha</button>
      </form>
      <form onSubmit={criar} className="formulario em-linha">
        <label>
          Nome da nova campanha
          <input value={nova} onChange={(e) => setNova(e.target.value)} maxLength={120} required />
        </label>
        <button className="secundario">Criar campanha</button>
      </form>
    </main>
  );
}
