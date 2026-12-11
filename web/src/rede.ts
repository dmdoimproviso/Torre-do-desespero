/** Endereços aceitos: um projeto do Supabase na nuvem ou o Supabase local. */
export function urlValida(url: string): boolean {
  return /^https:\/\/[a-z0-9-]+\.supabase\.(co|com)\/?$/i.test(url) || /^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/i.test(url);
}

export const limparValor = (v: unknown): string => (typeof v === "string" ? v.trim().replace(/^["']|["']$/g, "") : "");

/** Falha de rede (sem resposta do servidor): o navegador não diz o motivo, só uma destas frases. */
export function ehErroDeRede(mensagem: string): boolean {
  return /failed to fetch|networkerror|load failed|network request failed/i.test(mensagem);
}

export function textoDeErroDeRede(host: string): string {
  return `Não consegui falar com o servidor (${host || "endereço não configurado"}). Confira se a URL do Supabase está certa no .env.local (ou nas variáveis do GitHub), se há internet e se algum bloqueador de anúncios, VPN ou rede da empresa está barrando o endereço.`;
}

/** Os textos de exemplo do .env.example, que ninguém trocou pelos valores reais do projeto. */
export function ehValorDeExemplo(url: string, chave: string): boolean {
  return /seu-projeto|seu-ref/i.test(url) || /^sua-chave/i.test(chave);
}
