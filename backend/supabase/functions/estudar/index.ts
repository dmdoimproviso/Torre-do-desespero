// Mestre. POST { habilidade_id, avancar_relogio? }
import { servir } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { estudar } from "../_shared/servicos/marcas.ts";
import type { Personagem, PersonagemHabilidade } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  const ph = corpo.habilidade_id ? await db.obter<PersonagemHabilidade>("personagem_habilidades", corpo.habilidade_id) : null;
  const pj = ph ? await db.obter<Personagem>("personagens", ph.personagem_id) : null;
  if (!pj) throw new ErroRegra(404, "Habilidade não encontrada.");
  const ch = await obterChamador(db, usuarioId, pj.campanha_id);
  return await estudar(db, ch, { habilidadeId: corpo.habilidade_id, avancarRelogio: corpo.avancar_relogio });
});
