export const FAIXAS: Record<string, string> = {
  ileso: "Ileso", ferido: "Ferido", gravemente_ferido: "Gravemente ferido", quase_morto: "Quase morto", derrotado: "Derrotado",
};

export interface EventoSimples {
  tipo: string;
  dados: Record<string, any>;
}

const resultadoDoAlvo = (a: { acertou: boolean; critico?: boolean; dano: number; derrotado?: boolean; condicoes?: string[] }): string => {
  const base = a.acertou ? `${a.critico ? "crítico, " : ""}${a.dano} de dano` : "errou";
  const extra = a.condicoes && a.condicoes.length > 0 ? `, ${a.condicoes.join(" e ")}` : "";
  return `${base}${extra}${a.derrotado ? ", derrotado" : ""}`;
};

/** Uma linha de texto para o registro do combate; eventos que o jogador não precisa ver devolvem null. */
export function linhaDoEvento(e: EventoSimples): string | null {
  const d = e.dados;
  switch (e.tipo) {
    case "combate_iniciado": return "O combate começou.";
    case "combate_encerrado": return "O combate terminou.";
    case "turno": return `Vez de ${d.de}, rodada ${d.rodada}.${d.dano_continuo > 0 ? ` ${d.dano_continuo} de dano contínuo.` : ""}`;
    case "preparo": return `${d.ator} prepara ${d.habilidade}.`;
    case "ataque": return `${d.ator} atacou ${d.alvo} (${d.arma}): ${resultadoDoAlvo(d as never)}.`;
    case "acao":
      return `${d.ator} usou ${d.habilidade}: ${(d.alvos as any[]).map((a) => `${a.nome}, ${resultadoDoAlvo(a)}`).join("; ")}.`;
    default: return null;
  }
}

export const TIPOS_DO_REGISTRO = ["combate_iniciado", "combate_encerrado", "turno", "preparo", "ataque", "acao"];

export const rotuloDeSlot = (s: "acao" | "movimento" | "reacao"): string => ({ acao: "Ação", movimento: "Movimento", reacao: "Reação" })[s];
