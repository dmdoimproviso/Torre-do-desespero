import type { Arma, Atributo, Atributos, Defesas, Especializacao, ModificadorAtributo, Tier } from "./regras/index.js";

export type Papel = "mestre" | "co_mestre" | "jogador" | "observador";
export interface Chamador {
  usuarioId: string;
  papel: Papel;
}
export const ehMestre = (p: Papel): boolean => p === "mestre" || p === "co_mestre";

export interface Membro { campanha_id: string; usuario_id: string; papel: Papel }

export interface Campanha {
  id: string;
  andar_atual: number;
  configuracao: Record<string, unknown>;
}

export interface Personagem {
  id: string;
  campanha_id: string;
  dono_id: string | null;
  tipo: "pj" | "npc";
  controle: "jogador" | "mestre";
  estado: "vivo" | "morte_verdadeira";
  nomeado: boolean;
  nome: string;
  altura_m: number | null;
  peso_kg: number | null;
  atributos: Atributos;
  nivel: number;
  vida_atual: number;
  mana_atual: number;
  resto_vida: number;
  resto_mana: number;
  moedas: number;
  desespero: number;
  mortes: number;
  fontes: Record<string, unknown>;
  condicoes: unknown[];
  flags: string[];
  especializacoes: Especializacao[];
  andar_atual: number;
  atributos_confirmados: boolean;
  modificadores: ModificadorAtributo[];
  pontos_atributo_pendentes: number;
  tracos: Array<Record<string, unknown>>;
}

export interface BibliotecaItem {
  id: string;
  campanha_id: string;
  tipo: string;
  chave: string;
  nome: string;
  dados: Record<string, any>;
  publico: boolean;
  versao: number;
}

export interface Item {
  id: string;
  campanha_id: string;
  personagem_id: string | null;
  biblioteca_id: string | null;
  nome: string;
  dados: Record<string, any>;
  local: "carregado" | "guardado" | "equipado" | "espolio" | "loja";
  slot?: string | null;
  quantidade: number;
  peso_kg: number;
  visivel_jogadores?: boolean;
  origem_morte_de?: string | null;
}

export interface PersonagemHabilidade {
  id: string;
  personagem_id: string;
  biblioteca_id: string | null;
  versao: number;
  termos: string[] | null;
  nivel: number;
  marcas: number;
  marcas_estudo_nivel: number;
  upgrades: string[];
  bloqueada: boolean;
  nome?: string | null;
  tier?: number;
  andar_criacao?: number;
  intensidade?: number | null;
  recarga_base?: number | null;
}

export interface Oferta {
  id: string;
  campanha_id: string;
  personagem_id: string;
  tipo: string;
  conteudo: Record<string, any>;
  gatilho_narrativo: string;
  estado: "rascunho" | "pendente" | "aceita" | "recusada" | "expirada";
}

export interface Combate {
  id: string;
  campanha_id: string;
  andar: number;
  rodada: number;
  estado: "preparando" | "ativo" | "encerrado";
  turno_atual: number;
  rev: number;
}

export interface Slots { acao: boolean; movimento: boolean; reacao: boolean }

export interface Participante {
  id: string;
  combate_id: string;
  personagem_id: string | null;
  criatura_id: string | null;
  nome: string;
  tipo: "pj" | "npc" | "monstro";
  iniciativa: number;
  per: number;
  ordem: number;
  visivel: boolean;
  estado_publico: Record<string, unknown>;
  slots: Slots;
  recargas: Record<string, number>;
}

export interface CondicaoAtiva {
  id: string;
  turnos: number;
  danoPorTurno?: number;
  fonte?: string;
}

export interface HabilidadeSnapshot {
  id: string;
  nome: string;
  termos: string[];
  tier: Tier;
  andar_criacao: number;
  intensidade?: number;
  recarga?: number;
  bloqueada?: boolean;
  upgrades?: string[];
  nivel?: number;
}

/** Estado completo de quem está no combate. Só o mestre e o servidor leem. */
export interface EstadoReal {
  vida: number;
  vidaMax: number;
  mana: number;
  manaMax: number;
  atributos: Atributos;
  maestria: number;
  defesas: Defesas;
  /** Limite do mod de AGI na Esquiva (99 = sem limite). */
  limiteModAGI: number;
  bonusEsquiva: number;
  tipoDanoArma: "impacto" | "cortante" | "perfurante";
  nucleos: string[];
  nomeado: boolean;
  desespero: number;
  condicoes: CondicaoAtiva[];
  absorcao: { pontos: number; turnos: number } | null;
  preparando: { habilidade: string } | null;
  morto: boolean;
  habilidades: HabilidadeSnapshot[];
  nivel: number;
  armaEquipada: { arma: Arma; tipoDano: "impacto" | "cortante" | "perfurante" } | null;
  especializacoes: Especializacao[];
  /** Usos de cada habilidade nesta cena (máx. 3 contam como marcas). */
  marcasCena: Record<string, number>;
  /** Alvos já atingidos pela propriedade Brutal neste combate. */
  brutalUsado: string[];
}

export interface Segredo { participante_id: string; estado_real: EstadoReal }

export interface Relogio {
  campanha_id: string;
  relogio_s: number;
  s_por_turno: number;
  modo: string;
  visibilidade: "visivel" | "aproximada" | "oculta";
  visivel_para: string[];
  amanhecer_h: number;
}

export interface CriaturaDados {
  atributos: Atributos;
  peso_kg?: number;
  defesas?: Partial<Defesas>;
  limite_mod_agi?: number;
  tipo_dano_arma?: EstadoReal["tipoDanoArma"];
  nucleos?: string[];
  nomeado?: boolean;
  desespero_base?: number;
  atributos_desespero?: Atributo[];
  maestria?: number;
  vida_bonus?: number;
  mana_bonus?: number;
  habilidades?: HabilidadeSnapshot[];
  nivel?: number;
  arma?: { categoria_arma: Arma["categoria"]; rank?: number; qualidade?: Arma["qualidade"]; nivel?: number; melhorias?: Arma["melhorias"]; tipo_dano?: "impacto" | "cortante" | "perfurante" };
  especializacoes?: Especializacao[];
}

export interface Evento {
  id: string | number;
  campanha_id: string;
  tipo: string;
  visibilidade: string;
  visivel_para: string[];
  dados: Record<string, any>;
  alvo_tabela?: string | null;
  alvo_id?: string | null;
  antes?: Record<string, any> | null;
  depois?: Record<string, any> | null;
  revertido_em?: string | null;
}
