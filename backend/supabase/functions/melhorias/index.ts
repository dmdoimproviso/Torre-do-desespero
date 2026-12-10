// Mestre:  { acao: "sugerir", habilidade_id }  |  { acao: "liberar", habilidade_id, opcoes: [ids] }
// Jogador: { acao: "escolher", oferta_id, opcao_id }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { escolher, liberar, sugerir } from "../_shared/servicos/melhorias.ts";
import type { Oferta, Personagem, PersonagemHabilidade } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  let campanhaId: string | undefined;
  if (corpo.acao === "escolher") {
    const o = corpo.oferta_id ? await db.obter<Oferta>("ofertas", corpo.oferta_id) : null;
    campanhaId = o?.campanha_id;
  } else {
    const ph = corpo.habilidade_id ? await db.obter<PersonagemHabilidade>("personagem_habilidades", corpo.habilidade_id) : null;
    const pj = ph ? await db.obter<Personagem>("personagens", ph.personagem_id) : null;
    campanhaId = pj?.campanha_id;
  }
  if (!campanhaId) throw new ErroRegra(404, "Habilidade ou oferta não encontrada.");
  const ch = await obterChamador(db, usuarioId, campanhaId);
  switch (corpo.acao) {
    case "sugerir": return await sugerir(db, ch, corpo.habilidade_id);
    case "liberar": return await liberar(db, ch, corpo.habilidade_id, Array.isArray(corpo.opcoes) ? corpo.opcoes : []);
    case "escolher": return await escolher(db, ch, corpo.oferta_id, corpo.opcao_id);
    default: throw new ErroRegra(422, 'Use acao "sugerir", "liberar" ou "escolher".');
  }
});
