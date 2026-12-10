// { acao: "equipar", personagem_id, item_id, slot: "elmo"|"peitoral"|"braceira"|"calcas"|"botas"|"arma_principal"|"arma_adicional"|"escudo" }
// { acao: "desequipar", personagem_id, item_id }  ·  { acao: "mover", personagem_id, item_id, local: "carregado"|"guardado" }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { desequipar, equipar, moverItem } from "../_shared/servicos/inventario.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  switch (corpo.acao) {
    case "equipar": return await equipar(db, ch, { personagemId: pj.id, itemId: corpo.item_id, slot: corpo.slot });
    case "desequipar": return await desequipar(db, ch, pj.id, corpo.item_id);
    case "mover": return await moverItem(db, ch, pj.id, corpo.item_id, corpo.local);
    default: throw new ErroRegra(422, 'Use acao "equipar", "desequipar" ou "mover".');
  }
});
