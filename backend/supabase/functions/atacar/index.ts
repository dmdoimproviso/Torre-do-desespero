// POST { combate_id, participante_id, alvo_id, duas_maos?, usar_movimento?, modo?, cobertura?, tags_extra? }
import { servir, rngSeguro } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { atacar } from "../_shared/servicos/ataque.ts";
import type { Combate } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const combate = corpo.combate_id ? await db.obter<Combate>("combates", corpo.combate_id) : null;
  if (!combate) throw new ErroRegra(404, "Combate não encontrado.");
  const ch = await obterChamador(db, usuarioId, combate.campanha_id);
  return await atacar(db, ch, {
    combateId: combate.id, participanteId: corpo.participante_id, alvoId: corpo.alvo_id,
    duasMaos: corpo.duas_maos === true, usarMovimento: corpo.usar_movimento === true,
    modo: corpo.modo, cobertura: corpo.cobertura, tagsExtra: corpo.tags_extra,
  }, rngSeguro());
});
