export type NivelVisibilidade = "visivel" | "aproximada" | "oculta";
export type Papel = "mestre" | "jogador" | "observador";

export interface ModoCena {
  id: string;
  sPorTurno: number;
  minS: number;
  maxS: number;
}

export const MODOS_PADRAO: Record<string, ModoCena> = {
  combate_rapido: { id: "combate_rapido", sPorTurno: 6, minS: 3, maxS: 10 },
  combate_longo: { id: "combate_longo", sPorTurno: 60, minS: 30, maxS: 600 },
  interacao: { id: "interacao", sPorTurno: 300, minS: 60, maxS: 3600 },
  exploracao: { id: "exploracao", sPorTurno: 600, minS: 60, maxS: 3600 },
  viagem: { id: "viagem", sPorTurno: 3600, minS: 900, maxS: 86400 },
  descanso: { id: "descanso", sPorTurno: 3600, minS: 3600, maxS: 86400 },
};

export interface Relogio {
  relogioS: number;
  modo: string;
  sPorTurno: number;
  visibilidade: NivelVisibilidade;
  /** Jogadores que enxergam o tempo mesmo quando oculto ou aproximado. */
  visivelPara: string[];
}

/** Troca de modo (ou de valor) em tempo real; respeita a faixa permitida. */
export function definirModo(r: Relogio, modo: ModoCena, sPorTurno: number = modo.sPorTurno): Relogio {
  if (sPorTurno < modo.minS || sPorTurno > modo.maxS) {
    throw new Error(`Tempo por turno fora da faixa de ${modo.id}: ${modo.minS} a ${modo.maxS} s.`);
  }
  return { ...r, modo: modo.id, sPorTurno };
}

/** O tempo avança no fim de cada turno da cena (em combate, no fim da rodada). */
export function avancarTurno(r: Relogio, turnos = 1): Relogio {
  return { ...r, relogioS: r.relogioS + r.sPorTurno * turnos };
}

export function avancar(r: Relogio, segundos: number): Relogio {
  return { ...r, relogioS: r.relogioS + segundos };
}

export type Periodo = "madrugada" | "manha" | "tarde" | "noite";

export function periodoDoDia(relogioS: number): Periodo {
  const hora = Math.floor((relogioS % 86400) / 3600);
  if (hora < 6) return "madrugada";
  if (hora < 12) return "manha";
  if (hora < 18) return "tarde";
  return "noite";
}

/** Índice do dia, com virada no horário de amanhecer (padrão 06:00). */
export function indiceDoDia(relogioS: number, amanhecerH = 6): number {
  return Math.floor((relogioS - amanhecerH * 3600) / 86400);
}

export const cruzouAmanhecer = (antes: number, depois: number, amanhecerH = 6): boolean =>
  indiceDoDia(depois, amanhecerH) > indiceDoDia(antes, amanhecerH);

export interface VisaoRelogio {
  exato?: { relogioS: number; sPorTurno: number; modo: string };
  periodo?: Periodo;
}

/**
 * O que o cliente recebe. Com tempo oculto, o servidor NÃO envia a hora:
 * a decisão é tomada aqui, no servidor, e nunca no cliente.
 */
export function visaoDoRelogio(r: Relogio, papel: Papel, idUsuario: string): VisaoRelogio {
  if (papel === "mestre") return { exato: { relogioS: r.relogioS, sPorTurno: r.sPorTurno, modo: r.modo }, periodo: periodoDoDia(r.relogioS) };
  const privilegiado = r.visivelPara.includes(idUsuario);
  if (r.visibilidade === "visivel" || privilegiado) {
    return { exato: { relogioS: r.relogioS, sPorTurno: r.sPorTurno, modo: r.modo }, periodo: periodoDoDia(r.relogioS) };
  }
  if (r.visibilidade === "aproximada") return { periodo: periodoDoDia(r.relogioS) };
  return {};
}
