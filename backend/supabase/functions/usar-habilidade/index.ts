// POST { combate_id, participante_id, habilidade_id, alvo_ids?, modo?, coberturas? }
import { servir, rngSeguro } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { usarHabilidade } from "../_shared/servicos/acao.ts";
import type { Combate } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const combate = corpo.combate_id ? await db.obter<Combate>("combates", corpo.combate_id) : null;
  if (!combate) throw new ErroRegra(404, "Combate não encontrado.");
  const ch = await obterChamador(db, usuarioId, combate.campanha_id);
  return await usarHabilidade(db, ch, {
    combateId: combate.id, participanteId: corpo.participante_id, habilidadeId: corpo.habilidade_id,
    alvoIds: Array.isArray(corpo.alvo_ids) ? corpo.alvo_ids : [], modo: corpo.modo, coberturas: corpo.coberturas,
  }, rngSeguro());
});
