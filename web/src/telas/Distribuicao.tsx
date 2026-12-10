import { useEffect, useRef, useState } from "react";
import { chamar, mensagemDe } from "../api";
import type { Rolagem } from "../api";
import { ATRIBUTOS_INFO } from "../atributos";
import { completo, iniciar, restantes, selecionar, tocarAtributo, valorDe } from "../distribuicao";

/** Etapa 2 da ficha: os valores rolados viram pedras que o jogador encaixa nos atributos. */
export default function Distribuicao({ rolagem, nome, aoConfirmar }: { rolagem: Rolagem; nome: string; aoConfirmar: () => void }) {
  const [estado, setEstado] = useState(() => iniciar(rolagem.valores, rolagem.rascunho));
  const [salvo, setSalvo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const primeira = useRef(true);
  const bandeja = restantes(estado);
  const escolhido = estado.selecionado !== null ? estado.valores[estado.selecionado] : null;

  // O progresso é guardado no servidor, para continuar depois em qualquer aparelho.
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    const t = setTimeout(async () => {
      try {
        await chamar("criar-personagem", { acao: "rascunho", rolagem_id: rolagem.id, atribuicao: estado.atribuicao });
        setSalvo("Progresso salvo.");
      } catch {
        setSalvo("Não foi possível salvar o progresso agora.");
      }
    }, 500);
    return () => clearTimeout(t);
  }, [estado.atribuicao, rolagem.id]);

  async function confirmar() {
    setErro("");
    setOcupado(true);
    try {
      await chamar("criar-personagem", { acao: "confirmar", rolagem_id: rolagem.id, atribuicao: estado.atribuicao });
      aoConfirmar();
    } catch (e) {
      setErro(mensagemDe(e));
      setConfirmando(false);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="distribuicao">
      <h2>Distribua os valores de {nome}</h2>
      <p className="mudo" aria-live="polite">
        {escolhido !== null
          ? `Toque no atributo que vai receber o ${escolhido}.`
          : "Toque num valor da bandeja e depois no atributo. Toque num atributo preenchido para devolver o valor."}
      </p>

      <div className="bandeja" role="group" aria-label="Valores rolados">
        {bandeja.length === 0 ? (
          <p className="mudo">Todos os valores foram distribuídos.</p>
        ) : (
          bandeja.map((v) => (
            <button key={v.indice} className="pedra" aria-pressed={estado.selecionado === v.indice} onClick={() => setEstado(selecionar(estado, v.indice))}>
              {v.valor}
            </button>
          ))
        )}
      </div>

      <ul className="livro">
        {ATRIBUTOS_INFO.map((a) => {
          const v = valorDe(estado, a.id);
          return (
            <li key={a.id}>
              <button className="linha-atributo" onClick={() => setEstado(tocarAtributo(estado, a.id))} aria-label={v === undefined ? `${a.nome}: vazio` : `${a.nome}: ${v}. Toque para devolver o valor`}>
                <span className="info"><strong>{a.nome}</strong><small>{a.descricao}</small></span>
                <span className={v === undefined ? "encaixe" : "encaixe cheio"}>{v ?? ""}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="rodape-fixo">
        {salvo && <p className="mudo pequeno" role="status">{salvo}</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        {!completo(estado) ? (
          <p className="mudo">Faltam {bandeja.length} {bandeja.length === 1 ? "valor" : "valores"} para distribuir.</p>
        ) : confirmando ? (
          <>
            <p className="aviso">Depois de confirmar, só o mestre poderá alterar seus atributos.</p>
            <div className="duplo">
              <button className="secundario" onClick={() => setConfirmando(false)} disabled={ocupado}>Voltar</button>
              <button className="primario" onClick={confirmar} disabled={ocupado}>Travar atributos</button>
            </div>
          </>
        ) : (
          <button className="primario" onClick={() => setConfirmando(true)}>Confirmar distribuição</button>
        )}
      </div>
    </section>
  );
}
