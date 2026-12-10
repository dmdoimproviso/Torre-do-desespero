// Mestre. POST { campanha_id, horas, qualidade: "viagem"|"parado"|"abrigo"|"sono", personagem_ids?, sem_suprimentos?, avancar_relogio? }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { descansar } from "../_shared/servicos/descanso.ts";

servir(async ({ db, usuarioId, corpo }) => {
  if (!corpo.campanha_id) throw new ErroRegra(422, "Informe campanha_id.");
  const ch = await obterChamador(db, usuarioId, corpo.campanha_id);
  return await descansar(db, ch, {
    campanhaId: corpo.campanha_id, horas: Number(corpo.horas), qualidade: corpo.qualidade,
    personagemIds: corpo.personagem_ids, semSuprimentos: corpo.sem_suprimentos, avancarRelogio: corpo.avancar_relogio,
  });
});
