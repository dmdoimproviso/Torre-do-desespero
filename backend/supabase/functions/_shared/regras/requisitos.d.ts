import type { Atributo, Atributos } from "./tipos.js";
/** Requisitos de classe: informativos. Quem decide é o mestre, que pode ofertar mesmo sem cumprir. */
export type Requisito = {
    tipo: "flag";
    chave: string;
} | {
    tipo: "atributo";
    atributo: Atributo;
    min: number;
} | {
    tipo: "mortes";
    min: number;
} | {
    tipo: "nivel";
    min: number;
} | {
    tipo: "classe" | "raca" | "nucleo";
    chave: string;
} | {
    tipo: "especializacao";
    id: string;
    grauMin?: number;
};
export interface FichaParaRequisitos {
    flags: string[];
    atributos: Atributos;
    mortes: number;
    nivel: number;
    fontes: {
        classe?: string;
        raca?: string;
        nucleos?: string[];
    };
    especializacoes: Array<{
        id: string;
        grau: number;
    }>;
}
export interface ResultadoRequisitos {
    ok: boolean;
    faltando: Array<{
        requisito: Requisito;
        motivo: string;
    }>;
}
export declare function avaliarRequisitos(f: FichaParaRequisitos, requisitos: Requisito[]): ResultadoRequisitos;
