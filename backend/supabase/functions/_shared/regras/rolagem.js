import { cdRelativa, chanceSucesso, chanceCritico, faixaChance } from "./core.js";
import { dado } from "./rng.js";
export const LIMITES = { dadosPorGrupo: 200, lados: 1000, grupos: 20, repeticoes: 50, comprimento: 200, explosoes: 10 };
class ErroFormula extends Error {
}
const FUNCOES = {
    floor: { min: 1, max: 1, f: (a) => Math.floor(a[0]) },
    ceil: { min: 1, max: 1, f: (a) => Math.ceil(a[0]) },
    round: { min: 1, max: 1, f: (a) => Math.round(a[0]) },
    abs: { min: 1, max: 1, f: (a) => Math.abs(a[0]) },
    min: { min: 2, max: 10, f: (a) => Math.min(...a) },
    max: { min: 2, max: 10, f: (a) => Math.max(...a) },
};
class Parser {
    s;
    i = 0;
    grupos = 0;
    variaveis = new Set();
    constructor(s) {
        this.s = s;
    }
    ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i]))
        this.i++; }
    peek() { this.ws(); return this.s[this.i] ?? ""; }
    erro(msg) { throw new ErroFormula(`${msg} (posição ${this.i + 1}).`); }
    lerInteiro() {
        const m = /^\d+/.exec(this.s.slice(this.i));
        if (!m)
            return null;
        this.i += m[0].length;
        return Number(m[0]);
    }
    parse() {
        const n = this.expr();
        this.ws();
        if (this.i < this.s.length)
            this.erro(`Não entendi "${this.s[this.i]}"`);
        return n;
    }
    expr() {
        let a = this.termo();
        for (;;) {
            const c = this.peek();
            if (c === "+" || c === "-") {
                this.i++;
                a = { t: "bin", op: c, a, b: this.termo() };
            }
            else
                return a;
        }
    }
    termo() {
        let a = this.fator();
        for (;;) {
            const c = this.peek();
            if (c === "*" || c === "/") {
                this.i++;
                a = { t: "bin", op: c, a, b: this.fator() };
            }
            else
                return a;
        }
    }
    fator() {
        if (this.peek() === "-") {
            this.i++;
            return { t: "neg", a: this.fator() };
        }
        return this.primario();
    }
    primario() {
        const c = this.peek();
        if (c === "")
            this.erro("A fórmula terminou antes da hora");
        if (c === "(") {
            this.i++;
            const n = this.expr();
            if (this.peek() !== ")")
                this.erro("Falta fechar o parêntese");
            this.i++;
            return n;
        }
        if (c === "@") {
            this.i++;
            const m = /^[A-Za-z][A-Za-z0-9_]*/.exec(this.s.slice(this.i));
            if (!m)
                this.erro("Depois de @ vem o nome da variável");
            this.i += m[0].length;
            this.variaveis.add(m[0]);
            return { t: "var", nome: m[0] };
        }
        if (/\d/.test(c)) {
            const ini = this.i;
            const inteira = this.lerInteiro();
            if (this.s[this.i] === "d" && /[\d%]/.test(this.s[this.i + 1] ?? ""))
                return this.dado(inteira, ini);
            if (this.s[this.i] === "." && /\d/.test(this.s[this.i + 1] ?? "")) {
                this.i++;
                const frac = /^\d+/.exec(this.s.slice(this.i))[0];
                this.i += frac.length;
                return { t: "num", v: Number(`${inteira}.${frac}`) };
            }
            return { t: "num", v: inteira };
        }
        if (c === "d" && /[\d%]/.test(this.s[this.i + 1] ?? ""))
            return this.dado(1, this.i);
        const m = /^[a-z]+/.exec(this.s.slice(this.i));
        if (m && FUNCOES[m[0]]) {
            this.i += m[0].length;
            if (this.peek() !== "(")
                this.erro(`Depois de ${m[0]} vem um parêntese`);
            this.i++;
            const args = [this.expr()];
            while (this.peek() === ",") {
                this.i++;
                args.push(this.expr());
            }
            if (this.peek() !== ")")
                this.erro("Falta fechar o parêntese");
            this.i++;
            const f = FUNCOES[m[0]];
            if (args.length < f.min || args.length > f.max)
                this.erro(`${m[0]} recebe de ${f.min} a ${f.max} valores`);
            return { t: "fn", nome: m[0], args };
        }
        return this.erro(`Não entendi "${c}"`);
    }
    dado(n, ini) {
        this.i++; // o "d"
        let lados;
        if (this.s[this.i] === "%") {
            this.i++;
            lados = 100;
        }
        else
            lados = this.lerInteiro();
        if (n < 1 || n > LIMITES.dadosPorGrupo)
            this.erro(`Use de 1 a ${LIMITES.dadosPorGrupo} dados por grupo`);
        if (lados < 2 || lados > LIMITES.lados)
            this.erro(`Os dados têm de 2 a ${LIMITES.lados} lados`);
        if (++this.grupos > LIMITES.grupos)
            this.erro(`No máximo ${LIMITES.grupos} grupos de dados`);
        const mods = {};
        for (;;) {
            const resto = this.s.slice(this.i);
            let m;
            if ((m = /^(kh|kl|dh|dl)(\d*)/.exec(resto))) {
                if (mods.manter || mods.descartar)
                    this.erro("Use só um modificador de manter ou descartar");
                this.i += m[0].length;
                const alvo = { alto: m[1][1] === "h", n: m[2] ? Number(m[2]) : 1 };
                if (alvo.n < 1 || alvo.n >= n && m[1][0] === "d")
                    this.erro("Quantidade de dados a manter ou descartar inválida");
                if (m[1][0] === "k")
                    mods.manter = alvo;
                else
                    mods.descartar = alvo;
            }
            else if (resto.startsWith("!")) {
                this.i++;
                mods.explodir = true;
            }
            else if ((m = /^r(\d*)/.exec(resto))) {
                this.i += m[0].length;
                mods.rerrolar = m[1] ? Number(m[1]) : 1;
            }
            else
                break;
        }
        const cmp = /^(>=|<=|>|<|=)(\d+)/.exec(this.s.slice(this.i));
        if (cmp) {
            this.i += cmp[0].length;
            mods.contar = { op: cmp[1], v: Number(cmp[2]) };
        }
        return { t: "dado", n, lados, mods, notacao: this.s.slice(ini, this.i) };
    }
}
function analisar(formula) {
    const texto = formula.trim();
    if (!texto)
        throw new ErroFormula("Escreva uma fórmula, por exemplo 2d6+3.");
    if (texto.length > LIMITES.comprimento)
        throw new ErroFormula(`A fórmula passa de ${LIMITES.comprimento} caracteres.`);
    let corpo = texto;
    let repeticoes = 1;
    const rep = /^(\d+)\s*#\s*(.+)$/s.exec(texto);
    if (rep) {
        repeticoes = Number(rep[1]);
        corpo = rep[2];
        if (repeticoes < 1 || repeticoes > LIMITES.repeticoes)
            throw new ErroFormula(`Repita de 1 a ${LIMITES.repeticoes} vezes.`);
    }
    const p = new Parser(corpo);
    const no = p.parse();
    return { no, variaveis: [...p.variaveis], repeticoes };
}
/** Confere a fórmula sem rolar: devolve as variáveis que ela usa. */
export function validarFormula(formula) {
    try {
        const a = analisar(formula);
        return { ok: true, variaveis: a.variaveis, repeticoes: a.repeticoes };
    }
    catch (e) {
        if (e instanceof ErroFormula)
            return { ok: false, erro: e.message };
        throw e;
    }
}
function rolarGrupo(rng, n, lados, mods, notacao) {
    const dados = [];
    for (let i = 0; i < n; i++) {
        let v = dado(rng, lados);
        let rerrolado = false;
        if (mods.rerrolar !== undefined && v <= mods.rerrolar) {
            v = dado(rng, lados);
            rerrolado = true;
        }
        dados.push({ valor: v, descartado: false, rerrolado: rerrolado || undefined });
        if (mods.explodir) {
            let extra = 0;
            while (v === lados && extra < LIMITES.explosoes) {
                v = dado(rng, lados);
                dados.push({ valor: v, descartado: false, explodiu: true });
                extra++;
            }
        }
    }
    if (mods.manter || mods.descartar) {
        const ordem = dados.map((d, i) => i).sort((a, b) => dados[a].valor - dados[b].valor || a - b);
        let descartar;
        if (mods.manter) {
            const k = Math.min(mods.manter.n, dados.length);
            descartar = mods.manter.alto ? ordem.slice(0, dados.length - k) : ordem.slice(k);
        }
        else {
            const d = Math.min(mods.descartar.n, dados.length);
            descartar = mods.descartar.alto ? ordem.slice(dados.length - d) : ordem.slice(0, d);
        }
        for (const i of descartar)
            dados[i].descartado = true;
    }
    const mantidos = dados.filter((d) => !d.descartado);
    if (mods.contar) {
        const { op, v } = mods.contar;
        const ok = (x) => (op === ">=" ? x >= v : op === "<=" ? x <= v : op === ">" ? x > v : op === "<" ? x < v : x === v);
        const sucessos = mantidos.filter((d) => ok(d.valor)).length;
        return { notacao, dados, total: sucessos, sucessos };
    }
    return { notacao, dados, total: mantidos.reduce((s, d) => s + d.valor, 0) };
}
function avaliar(no, rng, vars, grupos) {
    switch (no.t) {
        case "num": return no.v;
        case "var": {
            const v = vars[no.nome];
            if (v === undefined)
                throw new ErroFormula(`Variável desconhecida: @${no.nome}.`);
            return v;
        }
        case "dado": {
            const g = rolarGrupo(rng, no.n, no.lados, no.mods, no.notacao);
            grupos.push(g);
            return g.total;
        }
        case "neg": return -avaliar(no.a, rng, vars, grupos);
        case "bin": {
            const a = avaliar(no.a, rng, vars, grupos);
            const b = avaliar(no.b, rng, vars, grupos);
            if (no.op === "/" && b === 0)
                throw new ErroFormula("Divisão por zero.");
            return no.op === "+" ? a + b : no.op === "-" ? a - b : no.op === "*" ? a * b : a / b;
        }
        case "fn": return FUNCOES[no.nome].f(no.args.map((x) => avaliar(x, rng, vars, grupos)));
    }
}
const arredondar = (n) => Math.round(n * 100) / 100;
/** Rola a fórmula; `variaveis` traz os valores de @nome (ficha, andar, especialização). */
export function rolarFormula(rng, formula, variaveis = {}) {
    try {
        const { no, variaveis: usadas, repeticoes } = analisar(formula);
        const repeticoesRoladas = [];
        for (let i = 0; i < repeticoes; i++) {
            const grupos = [];
            repeticoesRoladas.push({ total: arredondar(avaliar(no, rng, variaveis, grupos)), grupos });
        }
        return {
            ok: true, formula: formula.trim(), repeticoes: repeticoesRoladas, lista: repeticoes > 1, total: repeticoesRoladas[0].total,
            variaveis: Object.fromEntries(usadas.map((u) => [u, variaveis[u]])),
        };
    }
    catch (e) {
        if (e instanceof ErroFormula)
            return { ok: false, erro: e.message };
        throw e;
    }
}
export const DIFICULDADES = {
    facil: { indice: 0, rotulo: "Fácil" }, media: { indice: 1, rotulo: "Média" }, dificil: { indice: 2, rotulo: "Difícil" }, heroica: { indice: 3, rotulo: "Heroica" },
};
/** CD de uma dificuldade relativa: 10 + 5 × nível + mod de referência do andar. */
export const cdDaDificuldade = (d, modReferencia = 0) => cdRelativa(DIFICULDADES[d].indice, modReferencia);
/** d20 + os componentes (mod, maestria, especialização, extra). Crítico: 20 que também passa; sem CD só se vê o 20 natural. */
export function rolarTesteDetalhado(rng, e) {
    const modo = e.modo ?? "normal";
    const dados = [dado(rng, 20)];
    if (modo !== "normal")
        dados.push(dado(rng, 20));
    const escolhido = modo === "vantagem" ? Math.max(...dados) : modo === "desvantagem" ? Math.min(...dados) : dados[0];
    const bonus = e.componentes.reduce((s, c) => s + c.valor, 0);
    const total = escolhido + bonus;
    const base = { dados, dado: escolhido, componentes: e.componentes, bonus, total, modo, natural20: escolhido === 20 };
    if (e.cd === undefined)
        return base;
    const sucesso = total >= e.cd;
    return {
        ...base, cd: e.cd, sucesso, critico: sucesso && escolhido >= (e.margemCritico ?? 20),
        chance: chanceSucesso(bonus, e.cd, modo), chanceCritico: chanceCritico(bonus, e.cd, modo, e.margemCritico ?? 20), faixa: faixaChance(bonus, e.cd),
    };
}
