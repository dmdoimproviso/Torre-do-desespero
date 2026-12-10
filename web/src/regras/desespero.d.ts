import { type Atributo, type Atributos } from "./tipos.js";
export interface LimiarInstabilidade {
    /** Desespero mínimo (0 a 100) em que a faixa começa. */
    desde: number;
    faixa: string;
    efeito: string;
}
export declare const INSTABILIDADE_PADRAO: LimiarInstabilidade[];
export declare function faixaInstabilidade(desespero: number, tabela?: LimiarInstabilidade[]): LimiarInstabilidade;
export interface MonstroBase {
    vidaMax: number;
    manaMax: number;
    atributos: Atributos;
    /** Até 3 atributos que o Desespero reforça. */
    atributosDesespero: Atributo[];
}
/** Desespero D (0 a 100): vida e mana × (1 + 0,5 × D/100); atributos listados + ⌊10 × D/100⌋. */
export declare function escalarMonstro(m: MonstroBase, desespero: number): {
    vidaMax: number;
    manaMax: number;
    atributos: {
        FOR: number;
        RES: number;
        FUR: number;
        AGI: number;
        MAN: number;
        SOB: number;
        VON: number;
        CAR: number;
        INT: number;
        CON: number;
        PER: number;
    };
    bonusAtributo: number;
    multiplicadorPoder: number;
};
export declare const poderDeEncontro: (poder: number, desespero: number) => number;
export interface Causador {
    tipo: "monstro" | "npc" | "jogador" | "outro";
    nomeado?: boolean;
}
/** NPC nomeado ou outro jogador causam morte verdadeira; monstros comuns, renascimento. */
export declare function tipoDeMorte(c: Causador): "renascimento" | "verdadeira" | "criterio_do_mestre";
export interface PenalidadesRenascimento {
    desespero: true;
    traco: "leve" | "normal";
    /** Fração máxima dos recursos carregados perdida. */
    perdaRecursosMax: number;
    perdaEquipamento: boolean;
    bloqueioHabilidade: boolean;
}
/** Tabela padrão por número de mortes (o mestre pode sobrescrever). */
export declare function penalidadesPorMortes(mortes: number): PenalidadesRenascimento;
/** Vida e mana voltam ao máximo; condições são removidas e recargas zeradas. */
export declare function estadoAoRenascer(vidaMax: number, manaMax: number): {
    vida: number;
    mana: number;
    condicoes: string[];
    recargas: Record<string, number>;
};
export declare const CONDICOES: Record<string, "RES" | "VON">;
export declare const atributosDeResistencia: () => Atributo[];
