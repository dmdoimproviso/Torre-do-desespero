// Mestre. { acao: "sugerir", personagem_id }  ·  { acao: "aplicar", personagem_id, desespero?, traco?, perda_moedas?, perda_itens?, bloquear_habilidade? }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { aplicarPenalidades, sugerirPenalidades } from "../_shared/servicos/penalidades.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  switch (corpo.acao) {
    case "sugerir": return await sugerirPenalidades(db, ch, pj.id);
    case "aplicar": return await aplicarPenalidades(db, ch, pj.id, {
      desespero: corpo.desespero, traco: corpo.traco, perdaMoedas: corpo.perda_moedas, perdaItens: corpo.perda_itens, bloquearHabilidade: corpo.bloquear_habilidade,
    });
    default: throw new ErroRegra(422, 'Use acao "sugerir" ou "aplicar".');
  }
});
