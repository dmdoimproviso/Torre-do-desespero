// Utilitários HTTP das Edge Functions (Deno).
import { criarDb, usuarioDoJwt } from "./db_supabase.ts";
import type { Db } from "./db.ts";
import { ErroRegra } from "./erros.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (corpo: unknown, status = 200): Response =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** Rng do servidor, com entropia do sistema. */
export function rngSeguro(): () => number {
  return () => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296;
}

export interface Contexto {
  db: Db;
  usuarioId: string;
  corpo: Record<string, any>;
}

/** Envolve um handler: CORS, autenticação, JSON, e erros de regra com o status certo. */
export function servir(handler: (ctx: Contexto) => Promise<unknown>): void {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    try {
      if (req.method !== "POST") throw new ErroRegra(405, "Use POST.");
      const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
      const usuarioId = jwt ? await usuarioDoJwt(jwt) : null;
      if (!usuarioId) throw new ErroRegra(401, "Não autenticado.");
      const corpo = await req.json().catch(() => ({}));
      return json(await handler({ db: criarDb(jwt), usuarioId, corpo }));
    } catch (e) {
      if (e instanceof ErroRegra) return json({ erro: e.message, detalhes: e.detalhes }, e.status);
      const codigo = (e as { code?: string }).code;
      if (codigo === "40001") return json({ erro: "O combate mudou enquanto você agia. Tente de novo." }, 409);
      console.error(e);
      // Durante os testes, o motivo real vai junto na resposta para aparecer na tela. Tire o "detalhe" quando o sistema estiver estável.
      const detalhe = e instanceof Error ? e.message : String(e);
      return json({ erro: "Erro interno.", detalhe }, 500);
    }
  });
}
