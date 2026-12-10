import type { Atributo } from "./regras/index.js";

export interface InfoAtributo {
  id: Atributo;
  nome: string;
  descricao: string;
}

/** Na ordem em que aparecem na ficha. */
export const ATRIBUTOS_INFO: readonly InfoAtributo[] = [
  { id: "FOR", nome: "Força", descricao: "O esforço físico que uma ação exige." },
  { id: "RES", nome: "Resistência", descricao: "Suportar efeitos adversos do corpo." },
  { id: "FUR", nome: "Furtividade", descricao: "Esconder a própria presença." },
  { id: "AGI", nome: "Agilidade", descricao: "Mover-se em diferentes ambientes." },
  { id: "MAN", nome: "Manejo", descricao: "Usar armas e equipamentos." },
  { id: "SOB", nome: "Sobrevivência", descricao: "Encontrar e gerir recursos, calcular riscos e se manter vivo." },
  { id: "VON", nome: "Vontade", descricao: "Resistir a efeitos mentais e sustentar a mana." },
  { id: "CAR", nome: "Carisma", descricao: "Aceitação social, pela fala ou pela aparência." },
  { id: "INT", nome: "Inteligência", descricao: "Aprender habilidades e adquirir conhecimento." },
  { id: "CON", nome: "Conhecimento", descricao: "A memória do que já foi aprendido." },
  { id: "PER", nome: "Percepção", descricao: "Atenção ao que os sentidos captam ao redor." },
];

export const nomeDoAtributo = (id: Atributo): string => ATRIBUTOS_INFO.find((a) => a.id === id)?.nome ?? id;
