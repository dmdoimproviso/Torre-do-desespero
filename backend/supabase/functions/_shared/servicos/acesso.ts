import type { Db } from "../db.ts";
import { ErroRegra } from "../erros.ts";
import type { Chamador, Membro } from "../tipos.ts";

/** Papel do usuário na campanha; 403 se não for membro. */
export async function obterChamador(db: Db, usuarioId: string, campanhaId: string): Promise<Chamador> {
  const [m] = await db.listar<Membro>("membros", { campanha_id: campanhaId, usuario_id: usuarioId });
  if (!m) throw new ErroRegra(403, "Você não participa desta campanha.");
  return { usuarioId, papel: m.papel };
}
