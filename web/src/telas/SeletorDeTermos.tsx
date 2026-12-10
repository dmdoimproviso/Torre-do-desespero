import { compilarDoConstrutor, ORDEM_CATEGORIAS, ROTULO_CATEGORIA, alternarTermo, resumoCompilado, termosPorCategoria } from "../habilidades";
import type { Tier } from "../regras/index.js";

export interface ValorHabilidade {
  termos: string[];
  tier: Tier;
  intensidade: number;
  recarga: string;
}

export const HABILIDADE_VAZIA: ValorHabilidade = { termos: [], tier: 1, intensidade: 1, recarga: "" };

export const compilarValor = (v: ValorHabilidade, andarCriacao: number) =>
  v.termos.length === 0 ? null : compilarDoConstrutor({ termos: v.termos, tier: v.tier, andarCriacao, intensidade: v.intensidade, recarga: v.recarga === "" ? undefined : Number(v.recarga) });

/** Escolha dos termos de uma habilidade com o resumo calculado ao vivo pelo motor de regras. */
export default function SeletorDeTermos({ valor, aoMudar, andarCriacao }: { valor: ValorHabilidade; aoMudar: (v: ValorHabilidade) => void; andarCriacao: number }) {
  const porCategoria = termosPorCategoria();
  const comp = compilarValor(valor, andarCriacao);
  return (
    <>
      {ORDEM_CATEGORIAS.map((cat) => (
        <fieldset key={cat} className="escolha-itens">
          <legend>{ROTULO_CATEGORIA[cat]}{cat === "FORMA" ? " (uma)" : cat === "AREA" ? " (uma, opcional)" : " (até duas)"}</legend>
          <div className="escolha">
            {porCategoria[cat].map((t) => (
              <button key={t.id} type="button" className="chip" aria-pressed={valor.termos.includes(t.id)} onClick={() => aoMudar({ ...valor, termos: alternarTermo(valor.termos, t.id) })}>{t.rotulo}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="formulario">
        <div className="duplo">
          <label>Tier<select value={valor.tier} onChange={(e) => aoMudar({ ...valor, tier: Number(e.target.value) as Tier })}>{[1, 2, 3, 4].map((t) => <option key={t} value={t}>Tier {t}</option>)}</select></label>
          <label>Intensidade<select value={valor.intensidade} onChange={(e) => aoMudar({ ...valor, intensidade: Number(e.target.value) })}><option value={1}>100%</option><option value={0.75}>75%</option><option value={0.5}>50%</option></select></label>
          <label>Recarga<select value={valor.recarga} onChange={(e) => aoMudar({ ...valor, recarga: e.target.value })}><option value="">Padrão</option>{[0, 1, 2, 3, 4].map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
        </div>
      </div>
      {comp && (
        <div className="previa" aria-live="polite">
          {comp.valida ? <p><strong>{resumoCompilado(comp).join(", ")}.</strong></p> : comp.erros.map((e) => <p key={e} className="erro">{e}</p>)}
        </div>
      )}
    </>
  );
}

/** Termos que uma classe concede, sem limite por categoria. */
export function TermosConcedidos({ valor, aoMudar }: { valor: string[]; aoMudar: (v: string[]) => void }) {
  const porCategoria = termosPorCategoria();
  return (
    <>
      {ORDEM_CATEGORIAS.map((cat) => (
        <fieldset key={cat} className="escolha-itens">
          <legend>{ROTULO_CATEGORIA[cat]}</legend>
          <div className="escolha">
            {porCategoria[cat].map((t) => (
              <button key={t.id} type="button" className="chip" aria-pressed={valor.includes(t.id)} onClick={() => aoMudar(valor.includes(t.id) ? valor.filter((x) => x !== t.id) : [...valor, t.id])}>{t.rotulo}</button>
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}
