// Mestre. POST { acao: "adicionar" | "iniciar" | "proximo-turno" | "encerrar", combate_id, participantes? }
import { servir, rngSeguro } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { adicionarParticipantes, encerrarCombate, iniciarCombate, proximoTurno } from "../_shared/servicos/combate.ts";
import type { Combate } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const combate = corpo.combate_id ? await db.obter<Combate>("combates", corpo.combate_id) : null;
  if (!combate) throw new ErroRegra(404, "Combate não encontrado.");
  const ch = await obterChamador(db, usuarioId, combate.campanha_id);
  switch (corpo.acao) {
    case "adicionar": return await adicionarParticipantes(db, ch, combate.id, corpo.participantes ?? []);
    case "iniciar": return await iniciarCombate(db, ch, combate.id, rngSeguro());
    case "proximo-turno": return await proximoTurno(db, ch, combate.id);
    case "encerrar": return await encerrarCombate(db, ch, combate.id);
    default: throw new ErroRegra(422, 'Use acao "adicionar", "iniciar", "proximo-turno" ou "encerrar".');
  }
});
