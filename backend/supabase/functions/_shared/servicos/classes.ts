import { avaliarRequisitos } from "../regras/index.js";
import type { Requisito, ResultadoRequisitos } from "../regras/index.js";
import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { BibliotecaItem, Chamador, Oferta, Personagem } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";

function exigirMestre(ch: Chamador) {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre propõe mudanças de classe.");
}

async function carregarClasse(db: Db, campanhaId: string, chave: string): Promise<BibliotecaItem> {
  const [c] = await db.listar<BibliotecaItem>("biblioteca", { campanha_id: campanhaId, tipo: "classe", chave });
  if (!c) throw new ErroRegra(404, `Classe "${chave}" não existe na biblioteca desta campanha.`);
  return c;
}

export function avaliarClasseParaPersonagem(p: Personagem, classe: BibliotecaItem): ResultadoRequisitos {
  const f = (p.fontes ?? {}) as { classe?: string; raca?: string; nucleos?: string[] };
  return avaliarRequisitos(
    { flags: p.flags ?? [], atributos: p.atributos, mortes: p.mortes, nivel: p.nivel, fontes: f, especializacoes: (p.especializacoes ?? []).map((e) => ({ id: e.id, grau: e.grau })) },
    (classe.dados.requisitos ?? []) as Requisito[],
  );
}

async function carregarPersonagem(db: Db, id: string): Promise<Personagem> {
  const p = await db.obter<Personagem>("personagens", id);
  if (!p) throw new ErroRegra(404, "Personagem não encontrado.");
  return p;
}

/** Informativo: o que falta para a ficha cumprir os requisitos que o mestre definiu para a classe. */
export async function avaliarClasse(db: Db, ch: Chamador, personagemId: string, classeChave: string) {
  exigirMestre(ch);
  const p = await carregarPersonagem(db, personagemId);
  const classe = await carregarClasse(db, p.campanha_id, classeChave);
  return { classe: classe.nome, ...avaliarClasseParaPersonagem(p, classe) };
}

export interface EntradaOfertaClasse {
  personagemId: string;
  classe: string;
  /** Gatilho narrativo que justifica a proposta. */
  motivo: string;
}

/** O mestre propõe a troca de classe; o jogador aceita ou recusa. Requisitos pendentes só avisam. */
export async function ofertarClasse(db: Db, ch: Chamador, e: EntradaOfertaClasse) {
  exigirMestre(ch);
  const p = await carregarPersonagem(db, e.personagemId);
  if (p.tipo !== "pj" || p.estado !== "vivo" || p.controle !== "jogador") throw new ErroRegra(409, "Só é possível ofertar classe a um personagem de jogador vivo.");
  const classe = await carregarClasse(db, p.campanha_id, e.classe);
  const atual = ((p.fontes ?? {}) as { classe?: string }).classe;
  if (atual === classe.chave) throw new ErroRegra(409, "O personagem já tem esta classe.");
  const existentes = await db.listar<Oferta>("ofertas", { personagem_id: p.id, tipo: "classe", estado: "pendente" });
  if (existentes.some((o) => o.conteudo.classe === classe.chave)) throw new ErroRegra(409, "Já existe uma proposta pendente desta classe.");
  if (!e.motivo?.trim()) throw new ErroRegra(422, "Informe o motivo narrativo da proposta.");

  const av = avaliarClasseParaPersonagem(p, classe);
  const oferta = await db.inserir<Oferta>("ofertas", {
    campanha_id: p.campanha_id, personagem_id: p.id, tipo: "classe", estado: "pendente", gatilho_narrativo: e.motivo.trim(),
    criado_por: ch.usuarioId,
    conteudo: { classe: classe.chave, nome: classe.nome, descricao: classe.dados.descricao ?? "", classe_atual: atual ?? null, termos: classe.dados.termos ?? [] },
  });
  return { ofertaId: oferta.id, classe: classe.nome, requisitosPendentes: av.faltando.map((f) => f.motivo) };
}

/** O jogador aceita ou recusa a troca de classe. */
export async function responderClasse(db: Db, ch: Chamador, ofertaId: string, aceitar: boolean) {
  const o = await db.obter<Oferta>("ofertas", ofertaId);
  if (!o || o.tipo !== "classe") throw new ErroRegra(404, "Proposta de classe não encontrada.");
  const p = await carregarPersonagem(db, o.personagem_id);
  if (p.dono_id !== ch.usuarioId || p.controle !== "jogador") throw new ErroRegra(403, "Esta proposta não é sua.");
  if (o.estado !== "pendente") throw new ErroRegra(409, "Esta proposta já foi respondida.");
  if (p.estado !== "vivo") throw new ErroRegra(409, "Personagem em morte verdadeira.");

  if (!aceitar) {
    await db.atualizar("ofertas", o.id, { estado: "recusada", respondido_em: new Date().toISOString() });
    await db.inserir("eventos", { campanha_id: p.campanha_id, tipo: "classe_recusada", visibilidade: "mestre", visivel_para: [], dados: { personagem: p.id, classe: o.conteudo.classe } });
    return { aceita: false };
  }
  const f = { ...((p.fontes ?? {}) as Record<string, any>) };
  const anteriores: string[] = Array.isArray(f.classes_anteriores) ? [...f.classes_anteriores] : [];
  if (f.classe) anteriores.push(f.classe);
  const novas = { ...f, classe: o.conteudo.classe, classes_anteriores: anteriores };
  await db.rpc("aplicar_classe", { p_oferta: o.id, p_fontes: novas }, "servidor");
  return { aceita: true, classe: o.conteudo.nome as string, classeAnterior: f.classe ?? null, habilidadesMantidas: true };
}
