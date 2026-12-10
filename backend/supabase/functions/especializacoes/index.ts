// Mestre. POST { acao: "adicionar", personagem_id, especializacao: {id, nome, largura, atributo, grau, pai?, tags?}, forcar? }
//              | { acao: "remover", personagem_id, id }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { adicionarEspecializacao, removerEspecializacao } from "../_shared/servicos/especializacoes.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  switch (corpo.acao) {
    case "adicionar": return await adicionarEspecializacao(db, ch, pj.id, corpo.especializacao, corpo.forcar === true);
    case "remover": return await removerEspecializacao(db, ch, pj.id, corpo.id);
    default: throw new ErroRegra(422, 'Use acao "adicionar" ou "remover".');
  }
});
