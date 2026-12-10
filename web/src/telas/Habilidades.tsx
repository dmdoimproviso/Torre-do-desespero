import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, HabilidadeFicha, OfertaLinha } from "../api";
import { agruparEspecializacoes, compilarDoConstrutor, previaEmTexto, progressoDaHabilidade, resumoCompilado, textoDaEspecializacao, vagasDeMelhoria } from "../habilidades";
import type { Previa } from "../habilidades";
import { useAoVivo, useMeuPersonagem } from "../hooks";
import { compilarHabilidade, rotuloUpgrade } from "../regras/index.js";
import type { Tier } from "../regras/index.js";

interface OpcaoOferta { id: string; rotulo: string; previa: Previa }

export default function Habilidades({ campanha }: { campanha: CampanhaResumo }) {
  const { pj, recarregar } = useMeuPersonagem(campanha.id);
  const [habs, setHabs] = useState<HabilidadeFicha[] | null>(null);
  const [ofertas, setOfertas] = useState<OfertaLinha[]>([]);
  const [erro, setErro] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const pjId = pj?.id;

  const carregar = useCallback(async () => {
    if (!pjId) return;
    const { data: h } = await supabase.from("personagem_habilidades").select("*").eq("personagem_id", pjId).order("criado_em");
    setHabs((h ?? []) as HabilidadeFicha[]);
    const { data: o } = await supabase.from("ofertas").select("*").eq("personagem_id", pjId).eq("estado", "pendente").order("criado_em");
    setOfertas((o ?? []) as OfertaLinha[]);
  }, [pjId]);
  useEffect(() => { void carregar(); }, [carregar]);
  useAoVivo(`habs-${pjId ?? "nenhum"}`, pjId ? [
    { tabela: "personagem_habilidades", filtro: `personagem_id=eq.${pjId}` },
    { tabela: "ofertas", filtro: `personagem_id=eq.${pjId}` },
  ] : [], () => { void carregar(); void recarregar(); });

  if (pj === undefined || (pj && !habs)) return <p className="mudo">Abrindo suas habilidades…</p>;
  if (pj === null) return <section className="vazio"><h2>Habilidades</h2><p>Crie sua ficha na aba Ficha para receber habilidades.</p></section>;

  async function agir(tarefa: () => Promise<unknown>, sucesso: string) {
    setErro("");
    setMsg("");
    setOcupado(true);
    try {
      await tarefa();
      setMsg(sucesso);
      await carregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }
  const responderPorBanco = (o: OfertaLinha, aceitar: boolean) =>
    agir(async () => {
      const { error } = await supabase.rpc("responder_oferta", { p_oferta: o.id, p_aceitar: aceitar });
      if (error) throw new Error(error.message);
    }, aceitar ? "Aceito." : "Recusado.");
  const responderClasse = (o: OfertaLinha, aceitar: boolean) =>
    agir(() => chamar("classes", { acao: "responder", oferta_id: o.id, aceitar }), aceitar ? "Sua classe mudou. As habilidades que você já aprendeu continuam." : "Proposta recusada.");
  const escolher = (o: OfertaLinha, opcao: OpcaoOferta) =>
    agir(() => chamar("melhorias", { acao: "escolher", oferta_id: o.id, opcao_id: opcao.id }), `Melhoria escolhida: ${opcao.rotulo}.`);

  const agrupadas = agruparEspecializacoes(pj.especializacoes ?? []);

  return (
    <section>
      <h2>Habilidades</h2>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {msg && <p className="aviso" role="status">{msg}</p>}

      {ofertas.length > 0 && (
        <>
          <h3>Do mestre para você</h3>
          <ul className="livro">
            {ofertas.map((o) => (
              <li key={o.id} className="oferta">
                <OfertaVista o={o} />
                {o.tipo === "upgrade" ? (
                  <div className="escolha">
                    {((o.conteudo.opcoes ?? []) as OpcaoOferta[]).map((op) => (
                      <button key={op.id} className="opcao" disabled={ocupado} onClick={() => escolher(o, op)}>
                        <strong>{op.rotulo}</strong>
                        <small>{previaEmTexto(op.previa)}</small>
                      </button>
                    ))}
                  </div>
                ) : o.tipo === "habilidade" || o.tipo === "item" || o.tipo === "classe" ? (
                  <div className="duplo">
                    <button className="secundario" disabled={ocupado} onClick={() => (o.tipo === "classe" ? responderClasse(o, false) : responderPorBanco(o, false))}>Recusar</button>
                    <button className="primario" disabled={ocupado} onClick={() => (o.tipo === "classe" ? responderClasse(o, true) : responderPorBanco(o, true))}>Aceitar</button>
                  </div>
                ) : <p className="mudo pequeno">O mestre vai aplicar esta oferta.</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Suas habilidades</h3>
      {habs!.length === 0 ? <p className="vazio">Você ainda não tem habilidades. Quando o mestre enviar uma, ela aparece acima para você aceitar.</p> : (
        <ul className="livro">
          {habs!.map((h) => <CartaHabilidade key={h.id} h={h} temOferta={ofertas.some((o) => o.tipo === "upgrade" && o.conteudo.habilidade_id === h.id)} />)}
        </ul>
      )}

      <h3>Especializações</h3>
      {agrupadas.length === 0 ? <p className="mudo">Nenhuma especialização ainda. O mestre as adiciona depois de conversar com você.</p> : agrupadas.map((g) => (
        <div key={g.atributo} className="grupo">
          <h4>{g.nome}</h4>
          <ul className="lista-simples">{g.itens.map((e) => <li key={e.id}>{textoDaEspecializacao(e)}</li>)}</ul>
        </div>
      ))}
    </section>
  );
}

function OfertaVista({ o }: { o: OfertaLinha }) {
  const c = o.conteudo;
  if (o.tipo === "habilidade") {
    const comp = compilarDoConstrutor({ termos: c.termos ?? [], tier: (c.tier ?? 1) as Tier, andarCriacao: c.andar_criacao ?? 0, intensidade: c.intensidade ?? 1, recarga: c.recarga ?? undefined });
    return <><strong>Nova habilidade: {c.nome}</strong><small>{o.gatilho_narrativo}</small>{comp.valida && <small>{resumoCompilado(comp).join(", ")}</small>}</>;
  }
  if (o.tipo === "upgrade") return <><strong>Melhoria: {c.nome}</strong><small>{o.gatilho_narrativo}. Escolha uma opção.</small></>;
  if (o.tipo === "classe") return <><strong>Proposta de classe: {c.nome}</strong><small>{o.gatilho_narrativo}</small>{c.descricao && <small>{c.descricao}</small>}</>;
  if (o.tipo === "item") return <><strong>Novo item: {c.nome}</strong><small>{o.gatilho_narrativo}</small></>;
  return <><strong>Oferta do mestre</strong><small>{o.gatilho_narrativo}</small></>;
}

function CartaHabilidade({ h, temOferta }: { h: HabilidadeFicha; temOferta: boolean }) {
  const p = progressoDaHabilidade(h);
  const vagas = vagasDeMelhoria(h);
  const comp = h.termos ? compilarHabilidade({ termos: h.termos, tier: h.tier as Tier, andarCriacao: h.andar_criacao, intensidade: h.intensidade ?? undefined, recarga: h.recarga_base ?? undefined, upgrades: h.upgrades }) : null;
  return (
    <li className="habilidade">
      <div className="topo-hab">
        <strong>{h.nome ?? "Habilidade"}</strong>
        <span className="chip">Nível {h.nivel}</span>
      </div>
      <div className="barra" role="img" aria-label={p.maximo ? "Nível máximo" : `Marcas: ${p.marcas} de ${p.necessario}`}>
        <span className="rotulo">Marcas</span>
        <span className="trilho"><span className="enchimento mana" style={{ width: `${p.pct}%` }} /></span>
        <span className="numero">{p.maximo ? "máx." : `${p.marcas}/${p.necessario}`}</span>
      </div>
      {comp?.valida && <small className="mudo">{resumoCompilado(comp).join(", ")}</small>}
      {(h.upgrades ?? []).length > 0 && <div className="escolha">{h.upgrades.map((u, i) => <span key={`${u}${i}`} className="chip">{rotuloUpgrade(u)}</span>)}</div>}
      {vagas > 0 && !temOferta && <p className="aviso">Você tem {vagas} melhoria(s) a escolher. O mestre vai liberar as opções.</p>}
      {h.bloqueada && <p className="erro">Bloqueada até: {h.bloqueio_ate ?? "o mestre liberar"}.</p>}
    </li>
  );
}
