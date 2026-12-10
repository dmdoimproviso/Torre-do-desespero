import { ATRIBUTOS } from "./tipos.js";
// ---------- Habilidades: marcas de uso e estudo ----------
export const NIVEL_MAX_HABILIDADE = 5;
export const marcasParaNivel = (n) => 10 * n;
export const marcasUsoPorCena = (usos) => Math.min(3, Math.max(0, usos));
export const marcasEstudo = (modINT) => 3 + Math.floor(Math.max(0, modINT) / 2);
/** Adiciona marcas; estudo cobre no máximo 50% das marcas de cada nível e nunca sobe sozinho. */
export function adicionarMarcas(p, quantidade, origem) {
    let { nivel, marcas, marcasEstudoNivel } = p;
    if (nivel >= NIVEL_MAX_HABILIDADE)
        return { ...p };
    if (origem === "estudo") {
        const capacidade = Math.floor(0.5 * marcasParaNivel(nivel)) - marcasEstudoNivel;
        const aceito = Math.max(0, Math.min(quantidade, capacidade));
        marcas += aceito;
        marcasEstudoNivel += aceito;
    }
    else {
        marcas += quantidade;
    }
    while (nivel < NIVEL_MAX_HABILIDADE && marcas >= marcasParaNivel(nivel)) {
        marcas -= marcasParaNivel(nivel);
        nivel += 1;
        marcasEstudoNivel = 0;
    }
    if (nivel >= NIVEL_MAX_HABILIDADE)
        marcas = 0;
    return { nivel, marcas, marcasEstudoNivel };
}
// ---------- Nível, maestria e objetivos ----------
export const nivelPersonagem = (objetivosMaioresEEpicos) => 1 + objetivosMaioresEEpicos;
export const maestria = (nivel) => 2 + Math.floor((nivel - 1) / 4);
export const PONTOS_OBJETIVO = { menor: 1, maior: 3, epico: 5 };
/** No máximo metade dos pontos (arredondada para cima) no mesmo atributo, por objetivo. */
export function validarDistribuicaoObjetivo(tipo, distribuicao) {
    const total = PONTOS_OBJETIVO[tipo];
    const valores = ATRIBUTOS.map((a) => distribuicao[a] ?? 0);
    const erros = [];
    if (valores.some((v) => v < 0 || !Number.isInteger(v)))
        erros.push("Valores inválidos.");
    const soma = valores.reduce((a, b) => a + b, 0);
    if (soma !== total)
        erros.push(`Distribua exatamente ${total} ponto(s); foram ${soma}.`);
    if (Math.max(...valores) > Math.ceil(total / 2))
        erros.push(`No máximo ${Math.ceil(total / 2)} ponto(s) no mesmo atributo.`);
    return erros;
}
export const LARGURAS = {
    dominio: { grauMax: 2, custoPorPasso: 1, especificidade: 1 },
    especializacao: { grauMax: 4, custoPorPasso: 2, especificidade: 2 },
    foco: { grauMax: 6, custoPorPasso: 3, especificidade: 3 },
};
export const TETO_BONUS_TOTAL = 8;
export const TETO_BONUS_ITEM = 2;
export const grauMaximoPorNivel = (nivel) => (nivel <= 4 ? 2 : nivel <= 9 ? 4 : 6);
/** 6 pontos na criação, +2 por nível ganho. */
export const pontosEspecializacao = (nivel) => 6 + 2 * (nivel - 1);
/** Cada passo de +2 custa o valor da largura. */
export const custoEspecializacao = (largura, grau) => LARGURAS[largura].custoPorPasso * (grau / 2);
/** Especializações do atributo cujas marcas estão todas no contexto do teste. */
export function especializacoesAplicaveis(lista, atributo, contexto) {
    return lista.filter((e) => e.atributo === atributo && (e.tags ?? []).every((t) => contexto.includes(t)));
}
export function validarEspecializacoes(lista, nivel) {
    const erros = [];
    const porId = new Map(lista.map((e) => [e.id, e]));
    let gasto = 0;
    for (const e of lista) {
        if (e.grau % 2 !== 0 || e.grau < 2)
            erros.push(`${e.id}: grau deve ser +2, +4 ou +6.`);
        if (e.grau > LARGURAS[e.largura].grauMax)
            erros.push(`${e.id}: grau acima do máximo da largura.`);
        if (e.grau > grauMaximoPorNivel(nivel))
            erros.push(`${e.id}: grau acima do teto do nível ${nivel}.`);
        if (e.largura !== "dominio") {
            const pai = e.pai ? porId.get(e.pai) : undefined;
            if (!pai)
                erros.push(`${e.id}: falta o pai.`);
            else if (pai.grau < 2 || LARGURAS[pai.largura].especificidade >= LARGURAS[e.largura].especificidade)
                erros.push(`${e.id}: pai inválido.`);
        }
        gasto += custoEspecializacao(e.largura, e.grau);
    }
    if (gasto > pontosEspecializacao(nivel))
        erros.push(`Pontos de especialização insuficientes: ${gasto} de ${pontosEspecializacao(nivel)}.`);
    return erros;
}
/** Num teste vale só o bônus mais específico entre as especializações aplicáveis. */
export function bonusEspecializacao(aplicaveis, nivel) {
    if (aplicaveis.length === 0)
        return 0;
    const melhor = [...aplicaveis].sort((a, b) => LARGURAS[b.largura].especificidade - LARGURAS[a.largura].especificidade || b.grau - a.grau)[0];
    return Math.min(melhor.grau, grauMaximoPorNivel(nivel));
}
/** Especialização mais bônus de itens, com teto total de +8. */
export const bonusTotalTeste = (espec, itens) => Math.min(TETO_BONUS_TOTAL, espec + Math.min(TETO_BONUS_ITEM, itens));
