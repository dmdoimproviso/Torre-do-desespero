import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, ItemFicha } from "../api";
import { useAoVivo, useMeuPersonagem } from "../hooks";
import { cargaDe, defesaTotal, linhasDeSlots, slotsPossiveis } from "../mochila";
import { textoDaColeta } from "../itens";
import type { RespostaColeta } from "../itens";
import type { Atributos } from "../regras/index.js";

const arred = (n: number): string => (Math.round(n * 10) / 10).toString().replace(".", ",");

export default function Mochila({ campanha }: { campanha: CampanhaResumo }) {
  const { pj, recarregar } = useMeuPersonagem(campanha.id);
  const [itens, setItens] = useState<ItemFicha[] | null>(null);
  const [redor, setRedor] = useState<ItemFicha[]>([]);
  const [aberto, setAberto] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [avisos, setAvisos] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const pjId = pj?.id;

  const carregar = useCallback(async () => {
    if (!pjId) return;
    const { data, error } = await supabase.from("itens").select("*").eq("personagem_id", pjId).order("nome");
    if (error) setErro(error.message);
    else setItens((data ?? []) as ItemFicha[]);
    const { data: r } = await supabase.from("itens").select("*").eq("campanha_id", campanha.id).eq("local", "espolio").order("nome");
    setRedor((r ?? []) as ItemFicha[]);
  }, [pjId, campanha.id]);
  useEffect(() => { void carregar(); }, [carregar]);
  useAoVivo(`itens-${pjId ?? "nenhum"}`, pjId ? [{ tabela: "itens", filtro: `campanha_id=eq.${campanha.id}` }] : [], () => { void carregar(); void recarregar(); });

  if (pj === undefined) return <p className="mudo">Abrindo sua mochila…</p>;
  if (pj === null) return <section className="vazio"><h2>Mochila</h2><p>Crie sua ficha na aba Ficha para ter uma mochila.</p></section>;
  if (!pj.atributos_confirmados) return <section className="vazio"><h2>Mochila</h2><p>Confirme a distribuição dos atributos na aba Ficha primeiro.</p></section>;
  if (!itens) return <p className="mudo">Abrindo sua mochila…</p>;

  async function agir(corpo: Record<string, unknown>) {
    setErro("");
    setAvisos([]);
    setOcupado(true);
    try {
      const r = await chamar<{ avisos?: string[] }>("inventario", { personagem_id: pjId, ...corpo });
      setAvisos(r.avisos ?? []);
      setAberto(null);
      await carregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  async function coletar(i: ItemFicha) {
    setErro("");
    setAvisos([]);
    setOcupado(true);
    try {
      const r = await chamar<RespostaColeta>("coletar", { personagem_id: pjId, item_id: i.id });
      setAvisos([textoDaColeta(r)]);
      await carregar();
      await recarregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  const carga = cargaDe(itens, pj.moedas, pj.atributos as Atributos, pj.modificadores as never);
  const def = defesaTotal(itens);
  const mochila = itens.filter((i) => i.local === "carregado");
  const guardados = itens.filter((i) => i.local === "guardado");
  const pct = Math.min(100, (carga.pesoKg / carga.maxKg) * 100);

  return (
    <section>
      <h2>Mochila</h2>
      <div className="carga" role="img" aria-label={`Carga: ${carga.pesoKg} de ${carga.maxKg} quilos`}>
        <span>Carga {arred(carga.pesoKg)} de {arred(carga.maxKg)} kg</span>
        <span className="trilho"><span className={`enchimento ${carga.sobrecarregado ? "alerta" : "mana"}`} style={{ width: `${pct}%` }} /></span>
        {carga.sobrecarregado && <span className="chip aviso-chip">Sobrecarregado</span>}
      </div>
      <p className="mudo pequeno">
        Defesa física {arred(def.RF)}, contra perfuração {arred(def.RP)}, mágica {arred(def.RM)}.{" "}
        {def.limiteModAGI === null ? "Sem limite para o modificador de Agilidade." : `Modificador de Agilidade limitado a ${def.limiteModAGI >= 0 ? "+" : "−"}${Math.abs(def.limiteModAGI)}.`}
      </p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {avisos.map((a) => <p key={a} className="aviso" role="status">{a}</p>)}

      <h3>Equipado</h3>
      <ul className="livro">
        {linhasDeSlots(itens).map((l) => {
          const candidatos = mochila.filter((i) => slotsPossiveis(i).includes(l.slot.id));
          return (
            <li key={l.chave} className="linha-atributo estatica coluna">
              <span className="info">
                <strong>{l.slot.nome}</strong>
                <small>{l.item ? l.item.nome : "Vazio"}</small>
              </span>
              {l.item ? (
                <button className="secundario" disabled={ocupado} onClick={() => agir({ acao: "desequipar", item_id: l.item!.id })}>Tirar</button>
              ) : (
                <button className="secundario" disabled={ocupado || candidatos.length === 0} onClick={() => setAberto(aberto === l.chave ? null : l.chave)}>
                  {candidatos.length === 0 ? "Nada na mochila" : "Escolher"}
                </button>
              )}
              {aberto === l.chave && (
                <div className="escolha">
                  {candidatos.map((i) => (
                    <button key={i.id} className="chip" disabled={ocupado} onClick={() => agir({ acao: "equipar", item_id: i.id, slot: l.slot.id })}>{i.nome}</button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <h3>Na mochila</h3>
      {mochila.length === 0 ? <p className="mudo">A mochila está vazia.</p> : (
        <ul className="livro">
          {mochila.map((i) => (
            <li key={i.id} className="linha-atributo estatica coluna">
              <span className="info"><strong>{i.nome}{i.quantidade > 1 ? ` ×${i.quantidade}` : ""}</strong><small>{arred(Number(i.peso_kg) * i.quantidade)} kg</small></span>
              <span className="enviar">
                {slotsPossiveis(i).length === 1 && <button className="secundario" disabled={ocupado} onClick={() => agir({ acao: "equipar", item_id: i.id, slot: slotsPossiveis(i)[0] })}>Equipar</button>}
                {slotsPossiveis(i).length > 1 && (
                  <>
                    <button className="secundario" disabled={ocupado} onClick={() => agir({ acao: "equipar", item_id: i.id, slot: "arma_principal" })}>Como principal</button>
                    <button className="secundario" disabled={ocupado} onClick={() => agir({ acao: "equipar", item_id: i.id, slot: "arma_adicional" })}>Como adicional</button>
                  </>
                )}
                <button className="secundario" disabled={ocupado} onClick={() => agir({ acao: "mover", item_id: i.id, local: "guardado" })}>Guardar</button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h3>Ao seu redor</h3>
      {redor.length === 0 ? <p className="mudo">Nada para recolher por aqui.</p> : (
        <ul className="livro">
          {redor.map((i) => {
            const c = i.dados.coleta as { nome?: string; disponivel?: number; raridade?: string } | undefined;
            return (
              <li key={i.id} className="linha-atributo estatica">
                <span className="info">
                  <strong>{c ? `Ponto de coleta: ${c.nome}` : i.nome}</strong>
                  <small>{c ? `${c.disponivel} unidade(s), exige experiência no ofício para colher com maestria` : i.dados.tipo === "moedas" ? "Moedas" : `${arred(Number(i.peso_kg) * i.quantidade)} kg`}</small>
                </span>
                <button className="secundario" disabled={ocupado} onClick={() => coletar(i)}>{c ? "Colher" : "Pegar"}</button>
              </li>
            );
          })}
        </ul>
      )}

      <h3>Guardado</h3>
      {guardados.length === 0 ? <p className="mudo">Nada guardado. O que fica guardado não pesa na sua carga.</p> : (
        <ul className="livro">
          {guardados.map((i) => (
            <li key={i.id} className="linha-atributo estatica">
              <span className="info"><strong>{i.nome}{i.quantidade > 1 ? ` ×${i.quantidade}` : ""}</strong><small>{arred(Number(i.peso_kg) * i.quantidade)} kg</small></span>
              <button className="secundario" disabled={ocupado} onClick={() => agir({ acao: "mover", item_id: i.id, local: "carregado" })}>Trazer para a mochila</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
