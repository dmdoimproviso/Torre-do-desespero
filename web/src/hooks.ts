import { useCallback, useEffect, useState } from "react";
import { supabase } from "./api";
import type { Personagem } from "./api";

/** A ficha do usuário logado nesta campanha (o mestre também pode ter uma). */
export function useMeuPersonagem(campanhaId: string) {
  const [pj, setPj] = useState<Personagem | null | undefined>(undefined);
  const recarregar = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const { data } = await supabase.from("personagens").select("*").eq("campanha_id", campanhaId).eq("dono_id", u.user!.id).eq("tipo", "pj");
    setPj(((data ?? [])[0] as Personagem | undefined) ?? null);
  }, [campanhaId]);
  useEffect(() => { void recarregar(); }, [recarregar]);
  return { pj, recarregar };
}

export interface Assinatura {
  tabela: string;
  filtro?: string;
}

/** Atualiza a tela quando o banco muda (tempo real do Supabase). */
export function useAoVivo(canal: string, assinaturas: Assinatura[], aoMudar: () => void) {
  const chave = JSON.stringify(assinaturas);
  useEffect(() => {
    const ch = supabase.channel(canal);
    for (const a of assinaturas) {
      ch.on("postgres_changes", { event: "*", schema: "public", table: a.tabela, filter: a.filtro }, () => aoMudar());
    }
    ch.subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canal, chave]);
}
