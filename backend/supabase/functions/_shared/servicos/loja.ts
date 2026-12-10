import { RARIDADES, aplicarNegociacao, cdRelativa, indiceDoDia, maestria, mod, precoItem, precoVenda, resolverTeste } from "../regras/index.js";
import type { ItemPreco, Raridade, Rng } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { BibliotecaItem, Campanha, Chamador, Item, Personagem, Relogio } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";
import { atributosDoPersonagem, relogioAgora } from "./estado.ts";

export interface EntradaLoja {
  acao: "comprar" | "vender";
  personagemId: string;
  lojaId: string;
  /** Comprar: chave do item na biblioteca. */
  itemRef?: string;
  /** Vender: id do item do personagem. */
  itemId?: string;
  negociar?: boolean;
}

interface Estoque { ref: string; qtd?: number | null; preco?: number }

async function negociar(db: Db, campanha: Campanha, pj: Personagem, loja: BibliotecaItem, rng: Rng) {
  const [relogio] = await db.listar<Relogio>("relogios", { campanha_id: campanha.id });
  const dia = relogio ? indiceDoDia(Number(relogio.relogio_s), relogio.amanhecer_h) : 0;
  const chave = `negociacao:${loja.id}:${pj.id}`;
  const [flag] = await db.listar<{ valor: number }>("campanha_flags", { campanha_id: campanha.id, chave });
  if (flag && Number(flag.valor) === dia) throw new ErroRegra(409, "Você já negociou com este mercador hoje.");
  const atrs = atributosDoPersonagem(pj, await db.listar<Item>("itens", { personagem_id: pj.id }), await relogioAgora(db, campanha.id));
  const bonus = mod(atrs.CAR, pj.andar_atual ?? campanha.andar_atual) + maestria(pj.nivel);
  const cd = cdRelativa(1, Number((campanha.configuracao as any)?.mod_referencia ?? 0));
  const teste = resolverTeste(rng, bonus, cd);
  await db.upsert("campanha_flags", { campanha_id: campanha.id, chave, valor: dia }, ["campanha_id", "chave"]);
  return { sucesso: teste.sucesso, dado: teste.dado, total: teste.total, cd };
}

export async function loja(db: Db, ch: Chamador, e: EntradaLoja, rng: Rng) {
  const pj = await db.obter<Personagem>("personagens", e.personagemId);
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  if (!ehMestre(ch.papel) && (pj.dono_id !== ch.usuarioId || pj.controle !== "jogador")) throw new ErroRegra(403, "Este personagem não é seu.");
  if (pj.estado !== "vivo") throw new ErroRegra(409, "Personagem em morte verdadeira.");
  const campanha = await db.obter<Campanha>("campanhas", pj.campanha_id);
  const lojaItem = await db.obter<BibliotecaItem>("biblioteca", e.lojaId);
  if (!campanha || !lojaItem || lojaItem.tipo !== "loja" || lojaItem.campanha_id !== campanha.id) throw new ErroRegra(404, "Loja não encontrada.");
  if (!ehMestre(ch.papel) && !lojaItem.publico) throw new ErroRegra(403, "Esta loja não está disponível para você.");

  const neg = e.negociar ? await negociar(db, campanha, pj, lojaItem, rng) : undefined;

  if (e.acao === "comprar") {
    if (!e.itemRef) throw new ErroRegra(422, "Informe o item.");
    const estoque: Estoque[] = Array.isArray(lojaItem.dados.estoque) ? lojaItem.dados.estoque : [];
    const linha = estoque.find((x) => x.ref === e.itemRef);
    if (!linha) throw new ErroRegra(404, "Item fora do estoque desta loja.");
    if (linha.qtd !== undefined && linha.qtd !== null && linha.qtd <= 0) throw new ErroRegra(409, "Item esgotado.");
    const [item] = await db.listar<BibliotecaItem>("biblioteca", { campanha_id: campanha.id, tipo: "item", chave: e.itemRef });
    if (!item) throw new ErroRegra(404, "Item não cadastrado na biblioteca.");
    const raridade = (item.dados.raridade ?? "comum") as Raridade;
    const maxima = (lojaItem.dados.raridade_max ?? "rara") as Raridade;
    if (RARIDADES.indexOf(raridade) > RARIDADES.indexOf(maxima)) throw new ErroRegra(403, "A loja não vende itens desta raridade.");
    const base = linha.preco ?? precoItem(item.dados.categoria_preco as ItemPreco, raridade, item.dados.rank ?? lojaItem.dados.andar ?? 0);
    const preco = aplicarNegociacao(base, "compra", neg?.sucesso ?? false);
    if (pj.moedas < preco) throw new ErroRegra(409, `Moedas insuficientes: ${pj.moedas} de ${preco}.`);
    const saldo = await db.rpc<number>("aplicar_compra", {
      p_personagem: pj.id, p_preco: preco,
      p_item: { biblioteca_id: item.id, nome: item.nome, dados: item.dados, quantidade: 1, peso_kg: item.dados.peso_kg ?? 0 },
    }, "servidor");
    if (linha.qtd !== undefined && linha.qtd !== null) {
      const novo = estoque.map((x) => (x.ref === e.itemRef ? { ...x, qtd: (x.qtd ?? 0) - 1 } : x));
      await db.atualizar("biblioteca", lojaItem.id, { dados: { ...lojaItem.dados, estoque: novo } });
    }
    return { acao: "comprar" as const, item: item.nome, precoBase: base, preco, saldo, negociacao: neg };
  }

  if (!e.itemId) throw new ErroRegra(422, "Informe o item a vender.");
  const item = await db.obter<Item>("itens", e.itemId);
  if (!item || item.personagem_id !== pj.id) throw new ErroRegra(404, "Item não encontrado no seu inventário.");
  if (item.local === "equipado") throw new ErroRegra(409, "Desequipe o item antes de vender.");
  if (!item.dados.categoria_preco) throw new ErroRegra(422, "Este item não tem preço definido.");
  const base = precoVenda(precoItem(item.dados.categoria_preco as ItemPreco, (item.dados.raridade ?? "comum") as Raridade, item.dados.rank ?? 0));
  const valor = aplicarNegociacao(base, "venda", neg?.sucesso ?? false);
  const saldo = await db.rpc<number>("aplicar_venda", { p_personagem: pj.id, p_item: item.id, p_valor: valor }, "servidor");
  return { acao: "vender" as const, item: item.nome, precoBase: base, valor, saldo, negociacao: neg };
}
