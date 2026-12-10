export type NivelVisibilidade = "visivel" | "aproximada" | "oculta";
export type Papel = "mestre" | "jogador" | "observador";
export interface ModoCena {
    id: string;
    sPorTurno: number;
    minS: number;
    maxS: number;
}
export declare const MODOS_PADRAO: Record<string, ModoCena>;
export interface Relogio {
    relogioS: number;
    modo: string;
    sPorTurno: number;
    visibilidade: NivelVisibilidade;
    /** Jogadores que enxergam o tempo mesmo quando oculto ou aproximado. */
    visivelPara: string[];
}
/** Troca de modo (ou de valor) em tempo real; respeita a faixa permitida. */
export declare function definirModo(r: Relogio, modo: ModoCena, sPorTurno?: number): Relogio;
/** O tempo avança no fim de cada turno da cena (em combate, no fim da rodada). */
export declare function avancarTurno(r: Relogio, turnos?: number): Relogio;
export declare function avancar(r: Relogio, segundos: number): Relogio;
export type Periodo = "madrugada" | "manha" | "tarde" | "noite";
export declare function periodoDoDia(relogioS: number): Periodo;
/** Índice do dia, com virada no horário de amanhecer (padrão 06:00). */
export declare function indiceDoDia(relogioS: number, amanhecerH?: number): number;
export declare const cruzouAmanhecer: (antes: number, depois: number, amanhecerH?: number) => boolean;
export interface VisaoRelogio {
    exato?: {
        relogioS: number;
        sPorTurno: number;
        modo: string;
    };
    periodo?: Periodo;
}
/**
 * O que o cliente recebe. Com tempo oculto, o servidor NÃO envia a hora:
 * a decisão é tomada aqui, no servidor, e nunca no cliente.
 */
export declare function visaoDoRelogio(r: Relogio, papel: Papel, idUsuario: string): VisaoRelogio;
