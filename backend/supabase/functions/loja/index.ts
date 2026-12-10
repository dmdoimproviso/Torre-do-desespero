// POST { acao: "comprar"|"vender", personagem_id, loja_id, item_ref?, item_id?, negociar? }
import { servir, rngSeguro } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { loja } from "../_shared/servicos/loja.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  return await loja(db, ch, {
    acao: corpo.acao, personagemId: pj.id, lojaId: corpo.loja_id, itemRef: corpo.item_ref, itemId: corpo.item_id, negociar: corpo.negociar === true,
  }, rngSeguro());
});
