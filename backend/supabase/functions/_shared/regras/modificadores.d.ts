import { type Atributo, type Atributos } from "./tipos.js";
/** Buff, debuff ou regra do mestre que altera atributos (valor bruto) por um tempo ou até ser removido. */
export interface ModificadorAtributo {
    id: string;
    nome: string;
    tipo: "buff" | "debuff" | "item" | "regra";
    efeitos: Array<{
        atributo: Atributo;
        valor: number;
    }>;
    /** Fim, em segundos do relógio da campanha; sem valor, dura até o mestre remover. */
    ate_s?: number | null;
    origem?: string;
}
export declare const modificadorAtivo: (m: ModificadorAtributo, agoraS?: number) => boolean;
/** Atributos efetivos = base + modificadores ativos (mínimo 1). O mod de cada andar é calculado em cima deles. */
export declare function atributosEfetivos(base: Atributos, mods: ModificadorAtributo[], agoraS?: number): Atributos;
