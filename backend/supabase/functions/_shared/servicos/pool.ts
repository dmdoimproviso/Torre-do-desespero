import type { Db } from "../db.ts";
import type { BibliotecaItem, Personagem } from "../tipos.ts";

/**
 * Termos que o personagem pode usar: os da classe, raça e núcleos (campo dados.termos na biblioteca)
 * mais os concedidos por oferta (fontes.termos_extra). Sem nenhuma fonte com termos, não há restrição.
 */
export async function poolDoPersonagem(db: Db, p: Personagem): Promise<Set<string> | undefined> {
  const f = (p.fontes ?? {}) as { classe?: string; raca?: string; nucleos?: string[]; termos_extra?: string[] };
  const pedidos: Array<[string, string]> = [];
  if (f.classe) pedidos.push(["classe", f.classe]);
  if (f.raca) pedidos.push(["raca", f.raca]);
  for (const n of f.nucleos ?? []) pedidos.push(["nucleo", n]);
  const termos = new Set<string>(f.termos_extra ?? []);
  let achou = termos.size > 0;
  for (const [tipo, chave] of pedidos) {
    const [item] = await db.listar<BibliotecaItem>("biblioteca", { campanha_id: p.campanha_id, tipo, chave });
    const lista = item?.dados.termos;
    if (Array.isArray(lista)) { achou = true; for (const t of lista) termos.add(t as string); }
  }
  return achou ? termos : undefined;
}
