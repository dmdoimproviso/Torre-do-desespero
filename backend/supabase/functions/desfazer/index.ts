// Mestre. { acao: "historico", personagem_id, limite? }  ·  { acao: "desfazer", evento_id, forcar? }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { desfazer, historico } from "../_shared/servicos/desfazer.ts";
import type { Evento, Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  if (corpo.acao === "historico") {
    const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
    if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
    return await historico(db, await obterChamador(db, usuarioId, pj.campanha_id), pj.id, Number(corpo.limite ?? 50));
  }
  if (corpo.acao === "desfazer") {
    const [ev] = corpo.evento_id ? await db.listar<Evento>("eventos", { id: corpo.evento_id }) : [];
    if (!ev) throw new ErroRegra(404, "Evento não encontrado.");
    return await desfazer(db, await obterChamador(db, usuarioId, ev.campanha_id), ev.id, corpo.forcar === true);
  }
  throw new ErroRegra(422, 'Use acao "historico" ou "desfazer".');
});
