// Implementação de Db sobre supabase-js. Roda no Deno (Edge Functions); não é usada nos testes locais.
import { createClient } from "npm:@supabase/supabase-js@2";
import type { Db, Quem } from "./db.ts";

export function criarDb(jwtDoUsuario: string): Db {
  const url = Deno.env.get("SUPABASE_URL")!;
  const servico = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const usuario = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${jwtDoUsuario}` } },
    auth: { persistSession: false },
  });
  const falha = (contexto: string, erro: { message: string; code?: string }): never => {
    const e = new Error(`${contexto}: ${erro.message}`) as Error & { code?: string };
    e.code = erro.code;
    throw e;
  };
  return {
    async obter(tabela, valor, pk = "id") {
      const { data, error } = await servico.from(tabela).select("*").eq(pk, valor).maybeSingle();
      if (error) falha(`obter ${tabela}`, error);
      return data as never;
    },
    async listar(tabela, filtro = {}) {
      let q = servico.from(tabela).select("*");
      for (const [k, v] of Object.entries(filtro)) q = q.eq(k, v as never);
      const { data, error } = await q;
      if (error) falha(`listar ${tabela}`, error);
      return (data ?? []) as never;
    },
    async inserir(tabela, linha) {
      const { data, error } = await servico.from(tabela).insert(linha).select("*").single();
      if (error) falha(`inserir ${tabela}`, error);
      return data as never;
    },
    async atualizar(tabela, valor, patch, pk = "id") {
      const { error } = await servico.from(tabela).update(patch).eq(pk, valor);
      if (error) falha(`atualizar ${tabela}`, error);
    },
    async excluir(tabela, valor, pk = "id") {
      const { error } = await servico.from(tabela).delete().eq(pk, valor);
      if (error) falha(`excluir ${tabela}`, error);
    },
    async upsert(tabela, linha, conflito) {
      const { error } = await servico.from(tabela).upsert(linha, { onConflict: conflito.join(",") });
      if (error) falha(`upsert ${tabela}`, error);
    },
    async rpc(nome, args, como: Quem = "servidor") {
      const { data, error } = await (como === "usuario" ? usuario : servico).rpc(nome, args);
      if (error) falha(`rpc ${nome}`, error);
      return data as never;
    },
  };
}

/** Usuário dono do JWT (validado pelo Auth do Supabase). */
export async function usuarioDoJwt(jwt: string): Promise<string | null> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const c = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await c.auth.getUser(jwt);
  return error || !data.user ? null : data.user.id;
}
