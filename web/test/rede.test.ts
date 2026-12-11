import { test } from "node:test";
import assert from "node:assert/strict";
import { ehErroDeRede, ehValorDeExemplo, limparValor, textoDeErroDeRede, urlValida } from "../src/rede.ts";

test("endereços do Supabase aceitos e recusados", () => {
  assert.equal(urlValida("https://abcdefghijklmnopqrst.supabase.co"), true);
  assert.equal(urlValida("https://abcdefghijklmnopqrst.supabase.co/"), true);
  assert.equal(urlValida("http://127.0.0.1:54321"), true);
  assert.equal(urlValida("http://localhost:54321/"), true);
  assert.equal(urlValida(""), false);
  assert.equal(urlValida("abcdefghijklmnopqrst.supabase.co"), false); // sem https://
  assert.equal(urlValida("https://supabase.com/dashboard/project/abcdefghijklmnopqrst"), false); // endereço do painel
  assert.equal(urlValida("https://abcdefghijklmnopqrst.supabase.co/rest/v1"), false); // com caminho
  assert.equal(urlValida("http://abcdefghijklmnopqrst.supabase.co"), false); // sem https
});

test("valores do ambiente: espaços, quebras de linha e aspas sobrando", () => {
  assert.equal(limparValor("  https://x.supabase.co \n"), "https://x.supabase.co");
  assert.equal(limparValor('"sb_publishable_abc"'), "sb_publishable_abc");
  assert.equal(limparValor(undefined), "");
});

test("erros de rede dos três navegadores", () => {
  assert.equal(ehErroDeRede("Failed to fetch"), true); // Chrome e Edge
  assert.equal(ehErroDeRede("NetworkError when attempting to fetch resource."), true); // Firefox
  assert.equal(ehErroDeRede("Load failed"), true); // Safari
  assert.equal(ehErroDeRede("Invalid login credentials"), false);
  assert.ok(textoDeErroDeRede("abc.supabase.co").includes("abc.supabase.co"));
  assert.ok(textoDeErroDeRede("").includes("endereço não configurado"));
});

test("valores de exemplo do .env.example são reconhecidos", () => {
  assert.equal(ehValorDeExemplo("https://SEU-PROJETO.supabase.co", "SUA-CHAVE-ANON"), true);
  assert.equal(ehValorDeExemplo("https://abcdefghijklmnopqrst.supabase.co", "SUA-CHAVE-ANON"), true);
  assert.equal(ehValorDeExemplo("https://seu-ref.supabase.co", "sb_publishable_abc"), true);
  assert.equal(ehValorDeExemplo("https://abcdefghijklmnopqrst.supabase.co", "sb_publishable_abcdefghijklmnopqrstuvwxyz"), false);
});
