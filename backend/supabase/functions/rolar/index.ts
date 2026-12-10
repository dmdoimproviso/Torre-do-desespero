// POST { campanha_id, tipo: "formula" | "teste" | "modelo", formula?, modelo?, atributo?, dificuldade?, rotulo?, visibilidade?,
//        personagem_id?, cd?, modo?, bonus_extra?, tags_extra?, visivel_para? }  (os campos do mestre são recusados aos jogadores)
import { servir, rngSeguro } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { rolar } from "../_shared/servicos/rolagem.ts";

servir(async ({ db, usuarioId, corpo }) => {
  if (!corpo.campanha_id) throw new ErroRegra(422, "Informe campanha_id.");
  const ch = await obterChamador(db, usuarioId, corpo.campanha_id);
  return await rolar(db, ch, {
    campanhaId: corpo.campanha_id, tipo: corpo.tipo, personagemId: corpo.personagem_id, formula: corpo.formula, modelo: corpo.modelo,
    atributo: corpo.atributo, dificuldade: corpo.dificuldade, cd: corpo.cd, modo: corpo.modo, bonusExtra: corpo.bonus_extra,
    tagsExtra: corpo.tags_extra, rotulo: corpo.rotulo, visibilidade: corpo.visibilidade, visivelPara: corpo.visivel_para,
  }, rngSeguro());
});
