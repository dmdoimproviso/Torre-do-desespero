import { useCallback, useEffect, useState } from "react";
import { chamar, mensagemDe, supabase } from "../api";
import type { CampanhaResumo, CombateLinha, EventoLinha, ParticipanteLinha } from "../api";
import { FAIXAS, TIPOS_DO_REGISTRO, linhaDoEvento, rotuloDeSlot } from "../combate";
import { useAoVivo, useMeuPersonagem } from "../hooks";

interface Hab { id: string; nome: string; nivel: number }

export default function Combate({ campanha, mestre }: { campanha: CampanhaResumo; mestre: boolean }) {
  const { pj } = useMeuPersonagem(campanha.id);
  const [combate, setCombate] = useState<CombateLinha | null | undefined>(undefined);
  const [parts, setParts] = useState<ParticipanteLinha[]>([]);
  const [reais, setReais] = useState<Record<string, any>>({});
  const [log, setLog] = useState<EventoLinha[]>([]);
  const [habs, setHabs] = useState<Hab[]>([]);
  const [alvo, setAlvo] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [avisos, setAvisos] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const pjId = pj?.id;

  const carregar = useCallback(async () => {
    const { data: cs } = await supabase.from("combates").select("*").eq("campanha_id", campanha.id).neq("estado", "encerrado").order("criado_em", { ascending: false }).limit(1);
    const c = ((cs ?? [])[0] as CombateLinha | undefined) ?? null;
    setCombate(c);
    if (!c) { setParts([]); setLog([]); return; }
    const { data: ps } = await supabase.from("combate_participantes").select("*").eq("combate_id", c.id).order("ordem");
    const lista = (ps ?? []) as ParticipanteLinha[];
    setParts(lista);
    const { data: ev } = await supabase.from("eventos").select("id, tipo, dados").eq("combate_id", c.id).eq("visibilidade", "publico").in("tipo", TIPOS_DO_REGISTRO).order("id", { ascending: false }).limit(12);
    setLog((ev ?? []) as EventoLinha[]);
    if (mestre && lista.length > 0) {
      const { data: ss } = await supabase.from("combate_segredos").select("*").in("participante_id", lista.map((p) => p.id));
      setReais(Object.fromEntries((ss ?? []).map((s: any) => [s.participante_id, s.estado_real])));
    }
  }, [campanha.id, mestre]);
  useEffect(() => { void carregar(); }, [carregar]);
  useAoVivo(`combate-${campanha.id}`, [
    { tabela: "combates", filtro: `campanha_id=eq.${campanha.id}` },
    { tabela: "combate_participantes" },
    { tabela: "eventos", filtro: `campanha_id=eq.${campanha.id}` },
  ], () => { void carregar(); });

  useEffect(() => {
    if (!pjId) return;
    supabase.from("personagem_habilidades").select("id, nome, nivel").eq("personagem_id", pjId).then(({ data }) =>
      setHabs(((data ?? []) as Array<{ id: string; nome: string | null; nivel: number }>).map((h) => ({ id: h.id, nome: h.nome ?? "Habilidade", nivel: h.nivel }))));
  }, [pjId]);

  async function executar(funcao: string, corpo: Record<string, unknown>) {
    setErro("");
    setAvisos([]);
    setOcupado(true);
    try {
      const r = await chamar<{ avisos?: string[] }>(funcao, corpo);
      setAvisos((r.avisos ?? []).filter((a) => !a.startsWith("Alcance")));
      await carregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  async function novoCombate() {
    setErro("");
    const { error } = await supabase.from("combates").insert({ campanha_id: campanha.id, andar: campanha.andar_atual });
    if (error) setErro(error.message);
    else await carregar();
  }

  if (combate === undefined) return <p className="mudo">Procurando o combate…</p>;
  if (!combate) {
    return (
      <section>
        <h2>Combate</h2>
        {mestre ? (
          <>
            <p className="mudo">Nenhum combate em andamento. Crie um, adicione os participantes e inicie para sortear a iniciativa.</p>
            <button className="primario" onClick={novoCombate}>Novo combate no andar {campanha.andar_atual}</button>
            {erro && <p className="erro" role="alert">{erro}</p>}
          </>
        ) : (
          <p className="vazio">Nenhum combate em andamento. Quando o mestre iniciar, a ordem de iniciativa aparece aqui.</p>
        )}
      </section>
    );
  }

  const ativo = combate.estado === "ativo";
  const atual = ativo ? parts[combate.turno_atual] : undefined;
  const meu = parts.find((p) => p.personagem_id && p.personagem_id === pjId);
  const atorId = mestre ? atual?.id : meu?.id;
  const ator = parts.find((p) => p.id === atorId);
  const minhaVez = ativo && !!atual && atorId === atual.id;
  const habilidades: Hab[] = mestre
    ? ((reais[atorId ?? ""]?.habilidades ?? []) as Array<{ id: string; nome: string; nivel?: number }>).map((h) => ({ id: h.id, nome: h.nome, nivel: h.nivel ?? 1 }))
    : habs;
  const base = { combate_id: combate.id, participante_id: atorId };

  return (
    <section>
      <h2>Combate</h2>
      <p className="mudo">
        {combate.estado === "preparando" ? "Preparando o combate." : `Rodada ${combate.rodada}. ${atual ? `Vez de ${atual.nome}.` : ""}`}
      </p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {avisos.map((a) => <p key={a} className="aviso" role="status">{a}</p>)}

      <ol className="ordem" aria-label="Ordem de iniciativa">
        {parts.map((p, i) => {
          const pub = p.estado_publico ?? {};
          const real = reais[p.id];
          const morto = !!pub.morto;
          return (
            <li key={p.id} className={`${ativo && i === combate.turno_atual ? "vez" : ""} ${alvo === p.id ? "alvo" : ""} ${morto ? "morto" : ""}`}>
              <button onClick={() => setAlvo(alvo === p.id ? null : p.id)} aria-pressed={alvo === p.id}>
                <span className="ini">{p.iniciativa}</span>
                <span className="info">
                  <strong>{p.nome}{p.id === meu?.id ? " (você)" : ""}</strong>
                  <small>
                    {mestre && real ? `Vida ${real.vida} de ${real.vidaMax}, mana ${real.mana} de ${real.manaMax}`
                      : p.tipo === "pj" ? `Vida ${pub.vida ?? "?"} de ${pub.vidaMax ?? "?"}` : FAIXAS[pub.faixa as string] ?? ""}
                    {Array.isArray(pub.condicoes) && pub.condicoes.length > 0 ? `. ${pub.condicoes.join(", ")}` : ""}
                  </small>
                </span>
                {ativo && i === combate.turno_atual && <span className="chip">Vez</span>}
              </button>
            </li>
          );
        })}
      </ol>

      {ativo && ator && (
        <div className="acoes">
          <h3>{mestre ? `Agindo: ${ator.nome}` : "Sua vez"}</h3>
          <p className="mudo pequeno">
            {(["acao", "movimento", "reacao"] as const).map((s) => (
              <span key={s} className={`chip ${ator.slots[s] ? "" : "gasto"}`}>{rotuloDeSlot(s)}</span>
            ))}
          </p>
          {!minhaVez && <p className="mudo">Aguarde a sua vez. Toque num participante para escolher o alvo.</p>}
          {minhaVez && (
            <>
              <p className="mudo">{alvo ? `Alvo: ${parts.find((p) => p.id === alvo)?.nome}.` : "Toque num participante da lista para escolher o alvo."}</p>
              <button className="primario" disabled={ocupado || !alvo || !ator.slots.acao} onClick={() => executar("atacar", { ...base, alvo_id: alvo })}>Ataque básico</button>
              {habilidades.length > 0 && <h3>Habilidades</h3>}
              <ul className="livro">
                {habilidades.map((h) => {
                  const recarga = ator.recargas[h.id] ?? 0;
                  return (
                    <li key={h.id} className="linha-atributo estatica">
                      <span className="info"><strong>{h.nome}</strong><small>{recarga > 0 ? `Em recarga por ${recarga} turno(s)` : `Nível ${h.nivel}`}</small></span>
                      <button className="secundario" disabled={ocupado || recarga > 0} onClick={() => executar("usar-habilidade", { ...base, habilidade_id: h.id, alvo_ids: alvo ? [alvo] : [] })}>Usar</button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}

      {mestre && (
        <div className="acoes">
          <h3>Mestre</h3>
          {combate.estado === "preparando" && <Preparar campanha={campanha} combateId={combate.id} parts={parts} executar={executar} ocupado={ocupado} />}
          {ativo && (
            <div className="duplo">
              <button className="primario" disabled={ocupado} onClick={() => executar("combate", { combate_id: combate.id, acao: "proximo-turno" })}>Próximo turno</button>
              <button className="secundario" disabled={ocupado} onClick={() => executar("combate", { combate_id: combate.id, acao: "encerrar" })}>Encerrar combate</button>
            </div>
          )}
        </div>
      )}

      <h3>Registro</h3>
      {log.length === 0 ? <p className="mudo">Ainda não aconteceu nada.</p> : (
        <ol className="registro">
          {log.map((e) => { const t = linhaDoEvento(e); return t ? <li key={e.id}>{t}</li> : null; })}
        </ol>
      )}
    </section>
  );
}

interface FichaMini { id: string; nome: string }
interface CriaturaMini { id: string; nome: string }

function Preparar({ campanha, combateId, parts, executar, ocupado }: {
  campanha: CampanhaResumo; combateId: string; parts: ParticipanteLinha[];
  executar: (funcao: string, corpo: Record<string, unknown>) => Promise<void>; ocupado: boolean;
}) {
  const [fichas, setFichas] = useState<FichaMini[]>([]);
  const [criaturas, setCriaturas] = useState<CriaturaMini[]>([]);
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [criatura, setCriatura] = useState("");
  const [qtd, setQtd] = useState("1");

  useEffect(() => {
    supabase.from("personagens").select("id, nome").eq("campanha_id", campanha.id).eq("tipo", "pj").eq("atributos_confirmados", true).eq("andar_atual", campanha.andar_atual)
      .then(({ data }) => setFichas((data ?? []) as FichaMini[]));
    supabase.from("biblioteca").select("id, nome").eq("campanha_id", campanha.id).eq("tipo", "criatura").order("nome")
      .then(({ data }) => setCriaturas((data ?? []) as CriaturaMini[]));
  }, [campanha.id, campanha.andar_atual]);

  const jaNoCombate = new Set(parts.map((p) => p.personagem_id).filter(Boolean));
  const disponiveis = fichas.filter((f) => !jaNoCombate.has(f.id));

  async function adicionar() {
    const participantes: Array<Record<string, unknown>> = escolhidas.map((id) => ({ personagemId: id }));
    if (criatura) participantes.push({ criaturaId: criatura, qtd: Math.max(1, Number(qtd) || 1) });
    if (participantes.length === 0) return;
    await executar("combate", { combate_id: combateId, acao: "adicionar", participantes });
    setEscolhidas([]);
    setCriatura("");
  }

  return (
    <>
      <p className="mudo">Jogadores no andar {campanha.andar_atual}</p>
      <div className="escolha">
        {disponiveis.length === 0 && <span className="mudo">Todos já estão no combate.</span>}
        {disponiveis.map((f) => (
          <button key={f.id} className="chip" aria-pressed={escolhidas.includes(f.id)} onClick={() => setEscolhidas(escolhidas.includes(f.id) ? escolhidas.filter((x) => x !== f.id) : [...escolhidas, f.id])}>{f.nome}</button>
        ))}
      </div>
      <div className="formulario em-linha">
        <label>
          Criatura da biblioteca
          <select value={criatura} onChange={(e) => setCriatura(e.target.value)}>
            <option value="">Nenhuma</option>
            {criaturas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <label>
          Quantidade
          <input inputMode="numeric" value={qtd} onChange={(e) => setQtd(e.target.value)} />
        </label>
      </div>
      <div className="duplo">
        <button className="secundario" disabled={ocupado || (escolhidas.length === 0 && !criatura)} onClick={adicionar}>Adicionar ao combate</button>
        <button className="primario" disabled={ocupado || parts.length < 2} onClick={() => executar("combate", { combate_id: combateId, acao: "iniciar" })}>Iniciar e sortear a iniciativa</button>
      </div>
    </>
  );
}
