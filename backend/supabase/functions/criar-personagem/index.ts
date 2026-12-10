// Etapa 1: { acao: "criar", campanha_id, nome, altura_m, peso_kg, idade?, historia?, fontes? }  (cria a ficha e rola os 11 valores)
// Durante a distribuição: { acao: "rascunho", rolagem_id, atribuicao: { FOR: 3, RES: 0, ... } }  (atributo → posição do valor)
// Etapa 2: { acao: "confirmar", rolagem_id, atribuicao }  (trava os atributos)
// Mestre:  { acao: "nova-rolagem", personagem_id }
import { servir, rngSeguro } from "../_shared/http.ts";
import { ErroRegra } from "../_shared/erros.ts";
import { obterChamador } from "../_shared/servicos/acesso.ts";
import { confirmarAtributos, criarFicha, novaRolagem, salvarRascunho } from "../_shared/servicos/personagem.ts";
import type { Personagem } from "../_shared/tipos.ts";

servir(async ({ db, usuarioId, corpo }) => {
  if (corpo.acao === "criar") {
    if (!corpo.campanha_id) throw new ErroRegra(422, "Informe campanha_id.");
    const ch = await obterChamador(db, usuarioId, corpo.campanha_id);
    return await criarFicha(db, ch, corpo.campanha_id, rngSeguro(), {
      nome: corpo.nome, idade: corpo.idade, altura_m: Number(corpo.altura_m), peso_kg: Number(corpo.peso_kg), historia: corpo.historia, fontes: corpo.fontes,
    });
  }
  if (corpo.acao === "nova-rolagem") {
    const pj = corpo.personagem_id ? await db.obter<Personagem>("personagens", corpo.personagem_id) : null;
    if (!pj) throw new ErroRegra(404, "Personagem não encontrado.");
    return await novaRolagem(db, await obterChamador(db, usuarioId, pj.campanha_id), pj.id, rngSeguro());
  }
  if (corpo.acao === "rascunho" || corpo.acao === "confirmar") {
    const rol = corpo.rolagem_id ? await db.obter<{ campanha_id: string }>("rolagens_iniciais", corpo.rolagem_id) : null;
    if (!rol) throw new ErroRegra(404, "Rolagem não encontrada.");
    const ch = await obterChamador(db, usuarioId, rol.campanha_id);
    return corpo.acao === "rascunho"
      ? await salvarRascunho(db, ch, corpo.rolagem_id, corpo.atribuicao ?? {})
      : await confirmarAtributos(db, ch, corpo.rolagem_id, corpo.atribuicao ?? {});
  }
  throw new ErroRegra(422, 'Use acao "criar", "rascunho", "confirmar" ou "nova-rolagem".');
});
