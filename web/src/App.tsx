import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./api";
import type { CampanhaResumo, Papel } from "./api";
import Login from "./telas/Login";
import Campanhas from "./telas/Campanhas";
import Campanha from "./telas/Campanha";

export default function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
  const [aberta, setAberta] = useState<{ campanha: CampanhaResumo; papel: Papel } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => {
      setSessao(s);
      if (!s) setAberta(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (sessao === undefined) return <p className="carregando">Abrindo a torre…</p>;
  if (!sessao) return <Login />;
  if (!aberta) return <Campanhas aoAbrir={(campanha, papel) => setAberta({ campanha, papel })} />;
  return <Campanha campanha={aberta.campanha} papel={aberta.papel} aoSair={() => setAberta(null)} />;
}
