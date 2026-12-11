import { createClient } from "@supabase/supabase-js";
import type { Especializacao } from "./regras/index.js";

import { ehErroDeRede, ehValorDeExemplo, limparValor, textoDeErroDeRede, urlValida } from "./rede.ts";

const urlDoServidor = limparValor(import.meta.env.VITE_SUPABASE_URL);
const chaveDoServidor = limparValor(import.meta.env.VITE_SUPABASE_ANON_KEY);

/** Falso quando o .env.local (ou as variáveis do GitHub) estão ausentes ou com o endereço errado. */
export const usandoValoresDeExemplo = ehValorDeExemplo(urlDoServidor, chaveDoServidor);
export const servidorConfigurado = urlValida(urlDoServidor) && chaveDoServidor.length > 20 && !usandoValoresDeExemplo;
export const hostDoServidor = ((): string => { try { return new URL(urlDoServidor).host; } catch { return ""; } })();

// Com valores vazios o createClient quebra a página inteira; com estes provisórios a tela abre e explica o problema.
export const supabase = createClient(urlDoServidor || "https://nao-configurado.supabase.co", chaveDoServidor || "chave-nao-configurada");

export type Papel = "mestre" | "co_mestre" | "jogador" | "observador";
export const ehMestre = (p: Papel): boolean => p === "mestre" || p === "co_mestre";

export interface CampanhaResumo {
  id: string;
  nome: string;
  andar_atual: number;
  codigo_convite: string;
}

export interface Personagem {
  id: string;
  campanha_id: string;
  dono_id: string | null;
  nome: string;
  atributos: Record<string, number>;
  atributos_confirmados: boolean;
  vida_atual: number;
  mana_atual: number;
  moedas: number;
  andar_atual: number;
  pontos_atributo_pendentes: number;
  peso_kg: number | null;
  nivel: number;
  modificadores: Array<{ id: string; nome: string; tipo: string; efeitos: Array<{ atributo: string; valor: number }>; ate_s?: number | null }>;
  estado: string;
  especializacoes: Especializacao[];
}

export interface Rolagem {
  id: string;
  personagem_id: string;
  valores: number[];
  rascunho: Record<string, number>;
}

/** Chama uma Edge Function com a sessão atual. Os erros de regra chegam como mensagem legível. */
export async function chamar<T>(funcao: string, corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(funcao, { body: corpo });
  if (error) {
    let mensagem = error.message;
    try {
      const resposta = await (error as { context?: Response }).context?.json();
      if (resposta?.erro) mensagem = resposta.detalhe ? `${resposta.erro} ${resposta.detalhe}` : resposta.erro;
    } catch {
      /* mantém a mensagem original */
    }
    throw new Error(mensagem);
  }
  return data as T;
}

export const mensagemDe = (e: unknown): string => {
  if (!(e instanceof Error)) return "Algo deu errado. Tente de novo.";
  return ehErroDeRede(e.message) ? textoDeErroDeRede(hostDoServidor) : e.message;
};

export interface ItemFicha {
  id: string;
  nome: string;
  local: "carregado" | "guardado" | "equipado" | "espolio" | "loja";
  slot: string | null;
  quantidade: number;
  peso_kg: number;
  dados: Record<string, any>;
}

export interface CombateLinha {
  id: string;
  campanha_id: string;
  andar: number;
  rodada: number;
  estado: "preparando" | "ativo" | "encerrado";
  turno_atual: number;
}

export interface ParticipanteLinha {
  id: string;
  combate_id: string;
  personagem_id: string | null;
  nome: string;
  tipo: "pj" | "npc" | "monstro";
  iniciativa: number;
  ordem: number;
  estado_publico: Record<string, any>;
  slots: { acao: boolean; movimento: boolean; reacao: boolean };
  recargas: Record<string, number>;
}

export interface EventoLinha {
  id: number;
  tipo: string;
  dados: Record<string, any>;
}

export interface HabilidadeFicha {
  id: string;
  personagem_id: string;
  nome: string | null;
  nivel: number;
  marcas: number;
  marcas_estudo_nivel: number;
  upgrades: string[];
  bloqueada: boolean;
  bloqueio_ate: string | null;
  termos: string[] | null;
  tier: number;
  andar_criacao: number;
  intensidade: number | null;
  recarga_base: number | null;
}

export interface OfertaLinha {
  id: string;
  personagem_id: string;
  tipo: string;
  estado: string;
  gatilho_narrativo: string;
  conteudo: Record<string, any>;
}
