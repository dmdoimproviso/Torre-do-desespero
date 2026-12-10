// Mestre:  { acao: "conceder", personagem_id, pontos }
// Jogador: { acao: "gastar", personagem_id, distribuicao: { FOR: 2, AGI: 1 } }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { concederPontos, gastarPontos } from "../_shared/servicos/personagem.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  switch (corpo.acao) {
    case "conceder": return await concederPontos(db, ch, pj.id, Number(corpo.pontos));
    case "gastar": return await gastarPontos(db, ch, pj.id, corpo.distribuicao ?? {});
    default: throw new ErroRegra(422, 'Use acao "conceder" ou "gastar".');
  }
});
