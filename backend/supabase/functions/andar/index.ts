// Mestre. POST { campanha_id, andar, personagem_ids? }  (sem personagem_ids, move todos e muda o andar da campanha)
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { mudarAndar } from "../_shared/servicos/andar.ts";

servir(async ({ db, usuarioId, corpo }) => {
  if (!corpo.campanha_id) throw new ErroRegra(422, "Informe campanha_id.");
  const ch = await obterChamador(db, usuarioId, corpo.campanha_id);
  return await mudarAndar(db, ch, { campanhaId: corpo.campanha_id, andar: Number(corpo.andar), personagemIds: corpo.personagem_ids });
});
