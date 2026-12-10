import { useCallback, useEffect, useState } from "react";
import { mensagemDe, supabase } from "../api";
import type { CampanhaResumo } from "../api";
import { ATRIBUTOS_INFO } from "../atributos";
import {
  TIPOS_REQUISITO, chaveDe, criaturaVazia, descreverRequisito, formDeCriatura, montarClasse, montarCriatura, montarModificador, previaDaCriatura, requisitoDe,
} from "../biblioteca";
import type { DadosCriatura, FormCriatura, FormModificador, HabilidadeDaCriatura } from "../biblioteca";
import { nomeSugerido, slug } from "../habilidades";
import type { Atributo, Requisito } from "../regras/index.js";
import SeletorDeTermos, { HABILIDADE_VAZIA, TermosConcedidos, compilarValor } from "./SeletorDeTermos";
import { Rodape } from "./EditorBase";
import type { Entrada, PropsEditor } from "./EditorBase";
import { EditorItem, EditorLoja, EditorMaterial, EditorRolagem } from "./EditorConteudo";
import { ROTULO_CATEGORIA_MATERIAL, pontoDeColeta, resumoDoItem } from "../itens";
import type { ValorHabilidade } from "./SeletorDeTermos";

type Sub = "criatura" | "classe" | "modificador" | "item" | "material" | "loja" | "rolagem";
const SUBS: Array<[Sub, string, string]> = [["criatura", "Criaturas", "mon"], ["classe", "Classes", "cls"], ["modificador", "Modificadores", "mod"], ["item", "Itens", "itm"], ["material", "Materiais", "mat"], ["loja", "Lojas", "loj"], ["rolagem", "Rolagens", "rol"]];

/** Biblioteca do mestre: o conteúdo que alimenta combates, fichas e ofertas. */
export default function Biblioteca({ campanha }: { campanha: CampanhaResumo }) {
  const [sub, setSub] = useState<Sub>("criatura");
  return (
    <section>
      <h2>Biblioteca</h2>
      <p className="mudo">O conteúdo que você cria aqui fica disponível para combates, fichas e ofertas.</p>
      <nav className="sub-abas" aria-label="Tipos de conteúdo">
        {SUBS.map(([id, nome]) => <button key={id} aria-current={sub === id ? "page" : undefined} onClick={() => setSub(id)}>{nome}</button>)}
      </nav>
      <Lista key={sub} campanha={campanha} tipo={sub} prefixo={SUBS.find((s) => s[0] === sub)![2]} />
    </section>
  );
}

function Lista({ campanha, tipo, prefixo }: { campanha: CampanhaResumo; tipo: Sub; prefixo: string }) {
  const [entradas, setEntradas] = useState<Entrada[] | null>(null);
  const [editando, setEditando] = useState<Entrada | "novo" | null>(null);
  const [excluir, setExcluir] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [colocando, setColocando] = useState<string | null>(null);
  const [qtdColeta, setQtdColeta] = useState("5");
  const [aviso, setAviso] = useState("");

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from("biblioteca").select("id, chave, nome, publico, dados").eq("campanha_id", campanha.id).eq("tipo", tipo).order("nome");
    if (error) setErro(error.message);
    else setEntradas((data ?? []) as Entrada[]);
  }, [campanha.id, tipo]);
  useEffect(() => { void carregar(); }, [carregar]);

  async function salvar(nome: string, dados: Record<string, unknown>, publico: boolean, inicial?: Entrada) {
    const r = inicial
      ? await supabase.from("biblioteca").update({ nome, dados, publico }).eq("id", inicial.id)
      : await supabase.from("biblioteca").insert({ campanha_id: campanha.id, tipo, chave: chaveDe(prefixo, nome), nome, dados, publico });
    if (r.error) throw new Error(r.error.code === "23505" ? "Já existe um registro com este nome. Escolha outro nome." : r.error.message);
    setEditando(null);
    await carregar();
  }
  async function colocar(e: Entrada) {
    setErro("");
    const n = Number(qtdColeta);
    if (!Number.isInteger(n) || n < 1) return setErro("Informe quantas unidades o ponto tem.");
    const { error } = await supabase.from("itens").insert(pontoDeColeta(campanha.id, e.chave, e.nome, e.dados, n));
    if (error) return setErro(error.message);
    setColocando(null);
    setAviso(`Ponto de coleta colocado: ${e.nome}, ${n} unidade(s). Os jogadores o veem na aba Mochila, em "Ao seu redor".`);
  }
  async function remover(id: string) {
    setErro("");
    const { error } = await supabase.from("biblioteca").delete().eq("id", id);
    if (error) setErro(error.message);
    setExcluir(null);
    await carregar();
  }

  if (editando) {
    const inicial = editando === "novo" ? undefined : editando;
    const props = { campanha, inicial, aoSalvar: salvar, aoCancelar: () => setEditando(null) };
    return tipo === "criatura" ? <EditorCriatura {...props} /> : tipo === "classe" ? <EditorClasse {...props} /> : tipo === "item" ? <EditorItem {...props} /> : tipo === "material" ? <EditorMaterial {...props} /> : tipo === "loja" ? <EditorLoja {...props} /> : tipo === "rolagem" ? <EditorRolagem {...props} /> : <EditorModificador {...props} />;
  }
  const rotuloNovo = ({ criatura: "Nova criatura", classe: "Nova classe", modificador: "Nova regra de modificador", item: "Novo item", material: "Novo material", loja: "Nova loja", rolagem: "Novo modelo de rolagem" } as Record<Sub, string>)[tipo];
  return (
    <>
      <button className="primario" onClick={() => setEditando("novo")}>{rotuloNovo}</button>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="aviso" role="status">{aviso}</p>}
      {entradas === null ? <p className="mudo">Abrindo a biblioteca…</p> : entradas.length === 0 ? <p className="vazio">Nada aqui ainda.</p> : (
        <ul className="livro">
          {entradas.map((e) => (
            <li key={e.id} className="linha-atributo estatica coluna">
              <span className="info"><strong>{e.nome}</strong><small>{resumoDe(tipo, e)}</small></span>
              {excluir === e.id ? (
                <span className="enviar">
                  <button className="secundario" onClick={() => setExcluir(null)}>Manter</button>
                  <button className="primario" onClick={() => remover(e.id)}>Excluir de vez</button>
                </span>
              ) : (
                <span className="enviar">
                  <button className="secundario" onClick={() => setEditando(e)}>Editar</button>
                  {tipo === "material" && <button className="secundario" onClick={() => setColocando(colocando === e.id ? null : e.id)}>Colocar no local</button>}
                  <button className="link" onClick={() => setExcluir(e.id)}>Excluir</button>
                </span>
              )}
              {colocando === e.id && (
                <span className="enviar">
                  <input aria-label="Unidades disponíveis" inputMode="numeric" value={qtdColeta} onChange={(x) => setQtdColeta(x.target.value)} />
                  <button className="primario" onClick={() => colocar(e)}>Colocar o ponto de coleta</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function resumoDe(tipo: Sub, e: Entrada): string {
  const d = e.dados;
  if (tipo === "criatura") return `${d.nomeado ? "NPC nomeado. " : ""}${(d.habilidades ?? []).length} habilidade(s), Desespero base ${d.desespero_base ?? 0}.`;
  if (tipo === "classe") return `${e.publico ? "Visível aos jogadores" : "Só o mestre vê"}. ${(d.termos ?? []).length} termo(s), ${(d.requisitos ?? []).length} requisito(s).`;
  if (tipo === "rolagem") return `${d.formula}${e.publico ? "" : ". Só o mestre vê"}.`;
  if (tipo === "item") return resumoDoItem(d);
  if (tipo === "material") return `${ROTULO_CATEGORIA_MATERIAL[d.categoria as keyof typeof ROTULO_CATEGORIA_MATERIAL] ?? d.categoria}, ${d.raridade}, andar ${d.andar}. Pontos de propriedade: ${d.pontos_propriedade}.`;
  if (tipo === "loja") return `${e.publico ? "Aberta aos jogadores" : "Fechada"}. ${(d.estoque ?? []).length} item(ns) à venda, andar ${d.andar}.`;
  return ((d.efeitos ?? []) as Array<{ atributo: string; valor: number }>).map((x) => `${x.atributo} ${x.valor > 0 ? "+" : "−"}${Math.abs(x.valor)}`).join(", ");
}

function EditorCriatura({ campanha, inicial, aoSalvar, aoCancelar }: PropsEditor) {
  const [f, setF] = useState<FormCriatura>(() => (inicial ? formDeCriatura(inicial.nome, inicial.dados as Partial<DadosCriatura>) : criaturaVazia()));
  const [andar, setAndar] = useState(String(campanha.andar_atual));
  const [nova, setNova] = useState<ValorHabilidade>(HABILIDADE_VAZIA);
  const [nomeHab, setNomeHab] = useState("");
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const campo = <K extends keyof FormCriatura>(k: K, v: FormCriatura[K]) => setF({ ...f, [k]: v });
  const montado = montarCriatura(f);
  const previa = montado.dados && Number.isInteger(Number(andar)) && Number(andar) >= 0 ? previaDaCriatura(montado.dados, Number(andar)) : null;
  const compNova = compilarValor(nova, Number(andar) || 0);
  const nomeNova = nomeHab.trim() || nomeSugerido(nova.termos);

  function adicionarHabilidade() {
    if (!compNova?.valida || !nomeNova) return;
    const base = slug(nomeNova) || "habilidade";
    let id = base;
    for (let i = 2; f.habilidades.some((h) => h.id === id); i++) id = `${base}_${i}`;
    const h: HabilidadeDaCriatura = { id, nome: nomeNova, termos: nova.termos, tier: nova.tier, andar_criacao: Number(andar) || 0, intensidade: nova.intensidade, recarga: nova.recarga === "" ? undefined : Number(nova.recarga) };
    setF({ ...f, habilidades: [...f.habilidades, h] });
    setNova(HABILIDADE_VAZIA);
    setNomeHab("");
  }

  async function salvar() {
    setErros([]);
    if (!montado.dados) return setErros(montado.erros);
    setOcupado(true);
    try { await aoSalvar(f.nome.trim(), montado.dados as unknown as Record<string, unknown>, false, inicial); }
    catch (e) { setErros([mensagemDe(e)]); setOcupado(false); }
  }

  return (
    <div className="formulario">
      <h3>{inicial ? `Editar ${inicial.nome}` : "Nova criatura"}</h3>
      <label>Nome<input value={f.nome} onChange={(e) => campo("nome", e.target.value)} disabled={!!inicial} /></label>
      <fieldset className="escolha-itens">
        <legend>Atributos</legend>
        <div className="grade-atributos">
          {ATRIBUTOS_INFO.map((a) => (
            <label key={a.id}>{a.id}<input inputMode="numeric" value={f.atributos[a.id]} onChange={(e) => campo("atributos", { ...f.atributos, [a.id]: e.target.value })} /></label>
          ))}
        </div>
      </fieldset>
      <div className="duplo">
        <label>Peso (kg)<input inputMode="decimal" value={f.peso} onChange={(e) => campo("peso", e.target.value)} /></label>
        <label>Maestria<input inputMode="numeric" value={f.maestria} onChange={(e) => campo("maestria", e.target.value)} /></label>
        <label>Dano do ataque básico<select value={f.tipoDano} onChange={(e) => campo("tipoDano", e.target.value as FormCriatura["tipoDano"])}><option value="impacto">Impacto</option><option value="cortante">Cortante</option><option value="perfurante">Perfurante</option></select></label>
      </div>
      <fieldset className="escolha-itens">
        <legend>Defesas</legend>
        <div className="duplo">
          <label>Física<input inputMode="decimal" value={f.RF} onChange={(e) => campo("RF", e.target.value)} /></label>
          <label>Perfuração<input inputMode="decimal" value={f.RP} onChange={(e) => campo("RP", e.target.value)} /></label>
          <label>Mágica<input inputMode="decimal" value={f.RM} onChange={(e) => campo("RM", e.target.value)} /></label>
        </div>
        <label>Elementos cobertos (até 2, separados por vírgula)<input value={f.cobertura} onChange={(e) => campo("cobertura", e.target.value)} placeholder="fogo, agua" /></label>
        <label>Limite do modificador de Agilidade (vazio: sem limite)<input inputMode="numeric" value={f.limiteAgi} onChange={(e) => campo("limiteAgi", e.target.value)} /></label>
      </fieldset>
      <label>Núcleos (separados por vírgula; usados na oposição elemental)<input value={f.nucleos} onChange={(e) => campo("nucleos", e.target.value)} placeholder="terra" /></label>
      <fieldset className="escolha-itens">
        <legend>Desespero</legend>
        <label>Desespero base (0 a 100)<input inputMode="numeric" value={f.desespero} onChange={(e) => campo("desespero", e.target.value)} /></label>
        <p className="mudo pequeno">Reforça vida, mana e até 3 atributos. Quanto maior, mais forte e mais instável.</p>
        <div className="escolha">
          {ATRIBUTOS_INFO.map((a) => (
            <button key={a.id} type="button" className="chip" aria-pressed={f.atributosDesespero.includes(a.id)}
              onClick={() => campo("atributosDesespero", f.atributosDesespero.includes(a.id) ? f.atributosDesespero.filter((x: Atributo) => x !== a.id) : [...f.atributosDesespero, a.id])}>{a.id}</button>
          ))}
        </div>
      </fieldset>
      <div className="duplo">
        <label>Bônus de vida<input inputMode="numeric" value={f.vidaBonus} onChange={(e) => campo("vidaBonus", e.target.value)} /></label>
        <label>Bônus de mana<input inputMode="numeric" value={f.manaBonus} onChange={(e) => campo("manaBonus", e.target.value)} /></label>
      </div>
      <label className="marcar"><input type="checkbox" checked={f.nomeado} onChange={(e) => campo("nomeado", e.target.checked)} /> NPC nomeado (se derrotar um jogador, é morte verdadeira)</label>

      <h3>Habilidades</h3>
      {f.habilidades.length === 0 ? <p className="mudo">Sem habilidades: só o ataque básico.</p> : (
        <ul className="livro">
          {f.habilidades.map((h) => (
            <li key={h.id} className="linha-atributo estatica">
              <span className="info"><strong>{h.nome}</strong><small>Tier {h.tier}, {h.termos.length} termo(s)</small></span>
              <button className="secundario" onClick={() => setF({ ...f, habilidades: f.habilidades.filter((x) => x.id !== h.id) })}>Remover</button>
            </li>
          ))}
        </ul>
      )}
      <fieldset className="escolha-itens">
        <legend>Adicionar habilidade</legend>
        <SeletorDeTermos valor={nova} aoMudar={setNova} andarCriacao={Number(andar) || 0} />
        <label>Nome<input value={nomeHab} onChange={(e) => setNomeHab(e.target.value)} placeholder={nomeSugerido(nova.termos) || "Escolha a forma primeiro"} /></label>
        <button type="button" className="secundario" disabled={!compNova?.valida || !nomeNova} onClick={adicionarHabilidade}>Adicionar à criatura</button>
      </fieldset>

      <h3>Como ela fica</h3>
      <label>No andar<input inputMode="numeric" value={andar} onChange={(e) => setAndar(e.target.value)} /></label>
      {previa ? (
        <div className="previa" aria-live="polite">
          <p><strong>Vida {previa.vidaMax}, mana {previa.manaMax}, esquiva {previa.esquiva}.</strong></p>
          <p className="mudo">Reduz {previa.reducoes.fisica}% de dano físico, {previa.reducoes.perfuracao}% de perfuração e {previa.reducoes.magica}% de mágico genérico.{previa.multiplicadorDePoder > 1 ? ` Poder ×${Math.round(previa.multiplicadorDePoder * 100) / 100} pelo Desespero.` : ""}</p>
        </div>
      ) : <p className="mudo">Preencha os campos para ver a prévia.</p>}
      <Rodape erros={erros} ocupado={ocupado} aoSalvar={salvar} aoCancelar={aoCancelar} />
    </div>
  );
}

function EditorClasse({ inicial, aoSalvar, aoCancelar }: PropsEditor) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [descricao, setDescricao] = useState<string>(inicial?.dados.descricao ?? "");
  const [termos, setTermos] = useState<string[]>(inicial?.dados.termos ?? []);
  const [requisitos, setRequisitos] = useState<Requisito[]>(inicial?.dados.requisitos ?? []);
  const [publico, setPublico] = useState(inicial?.publico ?? false);
  const [tipoReq, setTipoReq] = useState<Requisito["tipo"]>("flag");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  function adicionarRequisito() {
    const r = requisitoDe(tipoReq, a, b);
    if (r.erro) return setErros([r.erro]);
    setErros([]);
    setRequisitos([...requisitos, r.requisito!]);
    setA("");
    setB("");
  }
  async function salvar() {
    setErros([]);
    const m = montarClasse({ nome, descricao, termos, requisitos, publico });
    if (!m.dados) return setErros(m.erros);
    setOcupado(true);
    try { await aoSalvar(nome.trim(), m.dados, publico, inicial); } catch (e) { setErros([mensagemDe(e)]); setOcupado(false); }
  }

  return (
    <div className="formulario">
      <h3>{inicial ? `Editar ${inicial.nome}` : "Nova classe"}</h3>
      <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} disabled={!!inicial} /></label>
      <label>Descrição para o jogador<textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></label>
      <label className="marcar"><input type="checkbox" checked={publico} onChange={(e) => setPublico(e.target.checked)} /> Visível aos jogadores (aparece na criação da ficha e nas propostas)</label>
      <h3>Termos que a classe concede</h3>
      <p className="mudo">Os termos de classe, raça e núcleo formam o que o personagem pode usar no construtor de habilidades. Sem nenhum, não há restrição.</p>
      <TermosConcedidos valor={termos} aoMudar={setTermos} />
      <h3>Requisitos (só avisam)</h3>
      {requisitos.length === 0 ? <p className="mudo">Nenhum requisito. Você decide a quem propor.</p> : (
        <ul className="livro">
          {requisitos.map((r, i) => (
            <li key={i} className="linha-atributo estatica">
              <span className="info"><strong>{descreverRequisito(r)}</strong></span>
              <button className="secundario" onClick={() => setRequisitos(requisitos.filter((_, j) => j !== i))}>Remover</button>
            </li>
          ))}
        </ul>
      )}
      <div className="duplo">
        <label>Tipo<select value={tipoReq} onChange={(e) => { setTipoReq(e.target.value as Requisito["tipo"]); setA(""); setB(""); }}>{TIPOS_REQUISITO.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select></label>
        {tipoReq === "atributo" ? (
          <>
            <label>Atributo<select value={a} onChange={(e) => setA(e.target.value)}><option value="">Escolha</option>{ATRIBUTOS_INFO.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
            <label>Mínimo<input inputMode="numeric" value={b} onChange={(e) => setB(e.target.value)} /></label>
          </>
        ) : (
          <>
            <label>{tipoReq === "mortes" || tipoReq === "nivel" ? "Mínimo" : "Nome"}<input value={a} onChange={(e) => setA(e.target.value)} /></label>
            {tipoReq === "especializacao" && <label>Grau<select value={b} onChange={(e) => setB(e.target.value)}><option value="">+2</option><option value="4">+4</option><option value="6">+6</option></select></label>}
          </>
        )}
      </div>
      <button type="button" className="secundario" onClick={adicionarRequisito}>Adicionar requisito</button>
      <Rodape erros={erros} ocupado={ocupado} aoSalvar={salvar} aoCancelar={aoCancelar} />
    </div>
  );
}

function EditorModificador({ inicial, aoSalvar, aoCancelar }: PropsEditor) {
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [tipo, setTipo] = useState<FormModificador["tipo"]>(inicial?.dados.tipo ?? "buff");
  const inicialEfeitos = ((inicial?.dados.efeitos ?? []) as Array<{ atributo: Atributo; valor: number }>).map((e) => ({ atributo: e.atributo, valor: String(e.valor) }));
  const [efeitos, setEfeitos] = useState<FormModificador["efeitos"]>([...inicialEfeitos, ...Array.from({ length: Math.max(1, 3 - inicialEfeitos.length) }, () => ({ atributo: "FOR" as Atributo, valor: "" }))].slice(0, 3));
  const [erros, setErros] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  async function salvar() {
    setErros([]);
    const m = montarModificador({ nome, tipo, efeitos });
    if (!m.dados) return setErros(m.erros);
    setOcupado(true);
    try { await aoSalvar(nome.trim(), m.dados, false, inicial); } catch (e) { setErros([mensagemDe(e)]); setOcupado(false); }
  }

  return (
    <div className="formulario">
      <h3>{inicial ? `Editar ${inicial.nome}` : "Nova regra de modificador"}</h3>
      <p className="mudo">Uma regra reutilizável: depois você a aplica a qualquer ficha em um toque, na aba Modificadores.</p>
      <label>Nome<input value={nome} onChange={(e) => setNome(e.target.value)} disabled={!!inicial} placeholder="Sangue frio, Veneno de serpente" /></label>
      <label>Tipo<select value={tipo} onChange={(e) => setTipo(e.target.value as FormModificador["tipo"])}><option value="buff">Buff</option><option value="debuff">Debuff</option><option value="regra">Regra do mestre</option></select></label>
      {efeitos.map((e, i) => (
        <div key={i} className="duplo">
          <label>Atributo<select value={e.atributo} onChange={(x) => setEfeitos(efeitos.map((y, j) => (j === i ? { ...y, atributo: x.target.value as Atributo } : y)))}>{ATRIBUTOS_INFO.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
          <label>Valor<input inputMode="numeric" value={e.valor} onChange={(x) => setEfeitos(efeitos.map((y, j) => (j === i ? { ...y, valor: x.target.value } : y)))} /></label>
        </div>
      ))}
      <Rodape erros={erros} ocupado={ocupado} aoSalvar={salvar} aoCancelar={aoCancelar} />
    </div>
  );
}
