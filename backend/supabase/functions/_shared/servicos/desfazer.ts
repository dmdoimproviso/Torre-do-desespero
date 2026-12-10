import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Chamador, Evento } from "../tipos.ts";
import { ehMestre } from "../tipos.ts";

const exigirMestre = (ch: Chamador) => {
  if (!ehMestre(ch.papel)) throw new ErroRegra(403, "Apenas o mestre vê o histórico e desfaz alterações.");
};

/** Comparação de JSON que ignora a ordem das chaves (o jsonb do banco não preserva a ordem). */
export function iguais(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => iguais(x, b[i]));
  const ka = Object.keys(a as object).sort();
  const kb = Object.keys(b as object).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && iguais((a as any)[k], (b as any)[k]));
}

const TIPOS_DESFAZIVEIS = new Set(["ficha_alterada", "item_alterado"]);

/** Mudanças da ficha e dos itens de um personagem, da mais recente para a mais antiga. */
export async function historico(db: Db, ch: Chamador, personagemId: string, limite = 50) {
  exigirMestre(ch);
  const fichas = await db.listar<Evento>("eventos", { alvo_tabela: "personagens", alvo_id: personagemId });
  const itens = (await db.listar<Evento>("eventos", { alvo_tabela: "itens" })).filter((e) => e.dados.personagem === personagemId);
  return [...fichas, ...itens]
    .sort((a, b) => Number(b.id) - Number(a.id))
    .slice(0, limite)
    .map((e) => ({
      id: e.id, tipo: e.tipo, quando: (e as any).criado_em ?? null,
      campos: e.tipo === "ficha_alterada" ? Object.keys(e.depois ?? {}) : [String(e.dados.operacao)],
      antes: e.antes, depois: e.depois, revertido: !!e.revertido_em,
    }));
}

/**
 * Desfaz uma alteração: devolve os valores de "antes". Se o campo já mudou de novo depois dessa alteração,
 * recusa (409), a menos que o mestre force. O próprio desfazer fica registrado e também pode ser desfeito.
 */
export async function desfazer(db: Db, ch: Chamador, eventoId: string | number, forcar = false) {
  exigirMestre(ch);
  const [ev] = (await db.listar<Evento>("eventos", { id: eventoId })) ?? [];
  if (!ev || !TIPOS_DESFAZIVEIS.has(ev.tipo)) throw new ErroRegra(404, "Alteração não encontrada ou que não pode ser desfeita.");
  if (ev.revertido_em) throw new ErroRegra(409, "Esta alteração já foi desfeita.");

  if (ev.alvo_tabela === "personagens") {
    const atual = await db.obter<Record<string, unknown>>("personagens", ev.alvo_id!);
    if (!atual) throw new ErroRegra(404, "Personagem não existe mais.");
    const conflitos = Object.keys(ev.depois ?? {}).filter((k) => !iguais(atual[k], ev.depois![k]));
    if (conflitos.length > 0 && !forcar) throw new ErroRegra(409, `Estes campos mudaram depois: ${conflitos.join(", ")}. Desfaça as mudanças mais recentes primeiro ou force.`, conflitos);
    await db.atualizar("personagens", ev.alvo_id!, ev.antes!);
  } else {
    const id = ev.alvo_id!;
    const atual = await db.obter<Record<string, unknown>>("itens", id);
    if (!ev.antes) {
      if (!atual) throw new ErroRegra(409, "O item já não existe.");
      if (!forcar && !iguais(atual, ev.depois)) throw new ErroRegra(409, "O item mudou depois dessa alteração.");
      await db.excluir("itens", id);
    } else if (!ev.depois) {
      if (atual) throw new ErroRegra(409, "O item já foi recriado.");
      await db.inserir("itens", ev.antes);
    } else {
      if (!atual) throw new ErroRegra(409, "O item já não existe.");
      if (!forcar && !iguais(atual, ev.depois)) throw new ErroRegra(409, "O item mudou depois dessa alteração.");
      const { id: _id, ...resto } = ev.antes;
      await db.atualizar("itens", id, resto);
    }
  }
  await db.rpc("marcar_evento_revertido", { p_evento: ev.id }, "usuario");
  return { desfeito: ev.id, tipo: ev.tipo };
}
