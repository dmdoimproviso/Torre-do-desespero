import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, ItemFicha } from "../api";
import { useAoVivo, useMeuPersonagem } from "../hooks";
import { precoDeVenda, textoDaLoja } from "../itens";
import type { EntradaEstoque, RespostaLoja } from "../itens";

interface LojaLinha { id: string; nome: string; dados: { andar?: number; estoque?: EntradaEstoque[] } }

export default function Loja({ campanha }: { campanha: CampanhaResumo }) {
  const { pj, recarregar } = useMeuPersonagem(campanha.id);
  const [lojas, setLojas] = useState<LojaLinha[] | null>(null);
  const [lojaId, setLojaId] = useState("");
  const [itens, setItens] = useState<ItemFicha[]>([]);
  const [negociar, setNegociar] = useState(false);
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const pjId = pj?.id;

  const carregar = useCallback(async () => {
    const { data: l } = await supabase.from("biblioteca").select("id, nome, dados").eq("campanha_id", campanha.id).eq("tipo", "loja").order("nome");
    setLojas((l ?? []) as LojaLinha[]);
    if (pjId) {
      const { data: i } = await supabase.from("itens").select("*").eq("personagem_id", pjId).order("nome");
      setItens((i ?? []) as ItemFicha[]);
    }
  }, [campanha.id, pjId]);
  useEffect(() => { void carregar(); }, [carregar]);
  useAoVivo(`loja-${campanha.id}`, [{ tabela: "biblioteca", filtro: `campanha_id=eq.${campanha.id}` }], () => { void carregar(); });

  if (pj === undefined || lojas === null) return <p className="mudo">Abrindo as lojas…</p>;
  if (pj === null || !pj.atributos_confirmados) return <section className="vazio"><h2>Loja</h2><p>Termine a sua ficha na aba Ficha para comprar e vender.</p></section>;
  if (lojas.length === 0) return <section className="vazio"><h2>Loja</h2><p>Nenhuma loja aberta por enquanto. Quando o mestre abrir uma, ela aparece aqui.</p></section>;

  const loja = lojas.find((l) => l.id === lojaId) ?? lojas[0]!;
  const estoque = loja.dados.estoque ?? [];
  const vendaveis = itens.filter((i) => (i.local === "carregado" || i.local === "guardado") && precoDeVenda(i.dados) !== undefined);

  async function agir(corpo: Record<string, unknown>) {
    setErro("");
    setMsg("");
    setOcupado(true);
    try {
      const r = await chamar<RespostaLoja>("loja", { personagem_id: pjId, loja_id: loja.id, negociar, ...corpo });
      setMsg(textoDaLoja(r));
      setNegociar(false);
      await carregar();
      await recarregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section>
      <h2>Loja</h2>
      <p className="mudo">Você tem {pj.moedas} moedas.</p>
      {lojas.length > 1 && (
        <label className="formulario">Mercador<select value={loja.id} onChange={(e) => setLojaId(e.target.value)}>{lojas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select></label>
      )}
      <label className="marcar"><input type="checkbox" checked={negociar} onChange={(e) => setNegociar(e.target.checked)} /> Tentar negociar um desconto (uma vez por dia com cada mercador)</label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {msg && <p className="aviso" role="status">{msg}</p>}

      <h3>{loja.nome}: à venda</h3>
      {estoque.length === 0 ? <p className="mudo">Nada à venda agora.</p> : (
        <ul className="livro">
          {estoque.map((e) => {
            const preco = e.preco ?? e.preco_exibido;
            const esgotado = e.qtd !== null && e.qtd !== undefined && e.qtd <= 0;
            return (
              <li key={e.ref} className="linha-atributo estatica">
                <span className="info"><strong>{e.nome}</strong><small>{preco} moedas{e.qtd === null || e.qtd === undefined ? "" : `, restam ${e.qtd}`}</small></span>
                <button className="secundario" disabled={ocupado || esgotado || (preco !== undefined && pj.moedas < preco)} onClick={() => agir({ acao: "comprar", item_ref: e.ref })}>{esgotado ? "Esgotado" : "Comprar"}</button>
              </li>
            );
          })}
        </ul>
      )}

      <h3>Vender</h3>
      <p className="mudo pequeno">A loja paga 40% do preço. Itens equipados precisam ser tirados antes.</p>
      {vendaveis.length === 0 ? <p className="mudo">Você não tem nada que a loja compre.</p> : (
        <ul className="livro">
          {vendaveis.map((i) => (
            <li key={i.id} className="linha-atributo estatica">
              <span className="info"><strong>{i.nome}{i.quantidade > 1 ? ` ×${i.quantidade}` : ""}</strong><small>{precoDeVenda(i.dados)} moedas, {i.local === "guardado" ? "guardado" : "na mochila"}</small></span>
              <button className="secundario" disabled={ocupado} onClick={() => agir({ acao: "vender", item_id: i.id })}>Vender</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
