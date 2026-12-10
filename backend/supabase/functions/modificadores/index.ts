// Mestre. { acao: "aplicar", personagem_id, regra? | nome, tipo?, efeitos: [{atributo, valor}], duracao_s? }  ·  { acao: "remover", personagem_id, id }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { aplicarModificador, removerModificador } from "../_shared/servicos/modificadores.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  switch (corpo.acao) {
    case "aplicar": return await aplicarModificador(db, ch, pj.id, { regra: corpo.regra, nome: corpo.nome, tipo: corpo.tipo, efeitos: corpo.efeitos, duracao_s: corpo.duracao_s });
    case "remover": return await removerModificador(db, ch, pj.id, corpo.id);
    default: throw new ErroRegra(422, 'Use acao "aplicar" ou "remover".');
  }
});
