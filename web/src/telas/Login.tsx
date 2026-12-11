import { useState } from "react";
import type { FormEvent } from "react";
import { hostDoServidor, mensagemDe, servidorConfigurado, supabase, usandoValoresDeExemplo } from "../api";

export default function Login() {
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setAviso("");
    setOcupado(true);
    try {
      if (criando) {
        const { data, error } = await supabase.auth.signUp({ email, password: senha, options: { data: { nome } } });
        if (error) throw error;
        if (!data.session) setAviso("Enviamos um link de confirmação para o seu e-mail. Abra-o e volte para entrar.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      }
    } catch (x) {
      setErro(mensagemDe(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="entrada">
      <h1 className="marca">Torre</h1>
      {!servidorConfigurado && (
        <p className="erro" role="alert">
          {usandoValoresDeExemplo ? "O site ainda está com os valores de exemplo do .env.example (SEU-PROJETO e SUA-CHAVE-ANON). Troque pelos dados reais do seu projeto." : "O site não está configurado para falar com o Supabase."} Confira a URL (formato https://SEU-REF.supabase.co) e a chave no arquivo .env.local, e reinicie o site. Se o site está no GitHub Pages, confira as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em Settings, Secrets and variables, Actions, aba Variables, e publique de novo.
        </p>
      )}
      <p className="lead">{criando ? "Crie sua conta para jogar ou mestrar." : "Entre para continuar sua campanha."}</p>
      <form onSubmit={enviar} className="formulario">
        {criando && (
          <label>
            Como quer ser chamado
            <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="nickname" required />
          </label>
        )}
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label>
          Senha
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete={criando ? "new-password" : "current-password"} minLength={6} required />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        {aviso && <p className="aviso" role="status">{aviso}</p>}
        <button className="primario" disabled={ocupado}>{criando ? "Criar conta" : "Entrar"}</button>
      </form>
      <button className="link" onClick={() => { setCriando(!criando); setErro(""); setAviso(""); }}>
        {criando ? "Já tenho conta" : "Ainda não tenho conta"}
      </button>
      <p className="mudo pequeno">Servidor: {hostDoServidor || "não configurado"}</p>
    </main>
  );
}
