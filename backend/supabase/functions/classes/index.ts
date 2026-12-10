// Mestre:  { acao: "avaliar", personagem_id, classe }  |  { acao: "ofertar", personagem_id, classe, motivo }
// Jogador: { acao: "responder", oferta_id, aceitar }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { avaliarClasse, ofertarClasse, responderClasse } from "../_shared/servicos/classes.ts";
import type { Oferta, Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  let campanhaId: string | undefined;
  if (corpo.acao === "responder") {
    campanhaId = (corpo.oferta_id ? await db.obter<Oferta>("ofertas", corpo.oferta_id) : null)?.campanha_id;
  } else {
    campanhaId = (corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null)?.campanha_id;
  }
  if (!campanhaId) throw new ErroRegra(404, "Personagem ou proposta não encontrada.");
  const ch = await obterChamador(db, usuarioId, campanhaId);
  switch (corpo.acao) {
    case "avaliar": return await avaliarClasse(db, ch, corpo.personagem_id, corpo.classe);
    case "ofertar": return await ofertarClasse(db, ch, { personagemId: corpo.personagem_id, classe: corpo.classe, motivo: corpo.motivo });
    case "responder": return await responderClasse(db, ch, corpo.oferta_id, corpo.aceitar === true);
    default: throw new ErroRegra(422, 'Use acao "avaliar", "ofertar" ou "responder".');
  }
});
