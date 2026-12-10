import { useCallback, useEffect, useState } from "react";
import { mensagemDe, supabase } from "../api";
import type { CampanhaResumo, ItemFicha, Personagem } from "../api";

const LOCAL: Record<string, string> = { carregado: "na mochila", guardado: "guardado", equipado: "equipado", espolio: "no espólio" };

/** Itens da ficha: o mestre entrega itens da biblioteca e remove o que for preciso. Tudo fica no histórico, com desfazer. */
export default function ItensDoMestre({ campanha, ficha }: { campanha: CampanhaResumo; ficha: Personagem }) {
  const [itens, setItens] = useState<ItemFicha[] | null>(null);
  const [biblioteca, setBiblioteca] = useState<Array<{ id: string; nome: string; dados: Record<string, any> }>>([]);
  const [escolhido, setEscolhido] = useState("");
  const [qtd, setQtd] = useState("1");
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const { data } = await supabase.from("itens").select("*").eq("personagem_id", ficha.id).order("nome");
    setItens((data ?? []) as ItemFicha[]);
  }, [ficha.id]);
  useEffect(() => { void carregar(); }, [carregar]);
  useEffect(() => {
    supabase.from("biblioteca").select("id, nome, dados").eq("campanha_id", campanha.id).eq("tipo", "item").order("nome").then(({ data }) => setBiblioteca((data ?? []) as Array<{ id: string; nome: string; dados: Record<string, any> }>));
  }, [campanha.id]);

  async function entregar() {
    setErro("");
    setMsg("");
    const item = biblioteca.find((i) => i.id === escolhido);
    const n = Number(qtd);
    if (!item || !Number.isInteger(n) || n < 1) return setErro("Escolha o item e uma quantidade inteira a partir de 1.");
    const { error } = await supabase.from("itens").insert({
      campanha_id: campanha.id, personagem_id: ficha.id, biblioteca_id: item.id, nome: item.nome, dados: item.dados, local: "carregado",
      quantidade: n, peso_kg: item.dados.peso_kg ?? 0, slot: null, visivel_jogadores: false,
    });
    if (error) return setErro(error.message);
    setMsg(`${item.nome} entregue a ${ficha.nome}${n > 1 ? ` (×${n})` : ""}. Fica na mochila; a carga é conferida quando o jogador mexer no inventário.`);
    setEscolhido("");
    setQtd("1");
    await carregar();
  }
  async function remover(i: ItemFicha) {
    setErro("");
    const { error } = await supabase.from("itens").delete().eq("id", i.id);
    if (error) setErro(mensagemDe(error));
    await carregar();
  }

  return (
    <>
      <h3>Entregar item</h3>
      {biblioteca.length === 0 ? <p className="vazio">Nenhum item na biblioteca. Crie itens na aba Biblioteca.</p> : (
        <div className="formulario em-linha">
          <label>Item<select value={escolhido} onChange={(e) => setEscolhido(e.target.value)}><option value="">Escolha</option>{biblioteca.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</select></label>
          <label>Quantidade<input inputMode="numeric" value={qtd} onChange={(e) => setQtd(e.target.value)} /></label>
        </div>
      )}
      {biblioteca.length > 0 && <button className="primario" disabled={!escolhido} onClick={entregar}>Entregar a {ficha.nome}</button>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {msg && <p className="aviso" role="status">{msg}</p>}

      <h3>Com {ficha.nome}</h3>
      {itens === null ? <p className="mudo">Abrindo os itens…</p> : itens.length === 0 ? <p className="mudo">Nenhum item.</p> : (
        <ul className="livro">
          {itens.map((i) => (
            <li key={i.id} className="linha-atributo estatica">
              <span className="info"><strong>{i.nome}{i.quantidade > 1 ? ` ×${i.quantidade}` : ""}</strong><small>{LOCAL[i.local] ?? i.local}{i.slot ? `, ${i.slot}` : ""}, {Number(i.peso_kg)} kg</small></span>
              <button className="secundario" onClick={() => remover(i)}>Remover</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
