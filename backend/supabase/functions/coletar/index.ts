// POST { personagem_id, item_id }  (espólio simples, moedas ou matéria-prima)
import { servir, rngSeguro } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { coletar } from "../_shared/servicos/coleta.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  return await coletar(db, ch, { personagemId: pj.id, itemId: corpo.item_id }, rngSeguro());
});
