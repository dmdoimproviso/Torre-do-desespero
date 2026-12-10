import { useState } from "react";
import { ehMestre } from "../api";
import type { CampanhaResumo, Papel } from "../api";
import Ficha from "./Ficha";
import Mesa from "./Mesa";
import Mochila from "./Mochila";
import Combate from "./Combate";
import Habilidades from "./Habilidades";
import Biblioteca from "./Biblioteca";
import Loja from "./Loja";
import Dados from "./Dados";

type Aba = "ficha" | "mochila" | "habilidades" | "loja" | "combate" | "dados" | "mesa" | "biblioteca";

export default function Campanha({ campanha: inicial, papel, aoSair }: { campanha: CampanhaResumo; papel: Papel; aoSair: () => void }) {
  const mestre = ehMestre(papel);
  const [andar, setAndar] = useState(inicial.andar_atual);
  const campanha = { ...inicial, andar_atual: andar };
  const [aba, setAba] = useState<Aba>("ficha");
  const abas: Array<[Aba, string]> = [["ficha", "Ficha"], ["mochila", "Mochila"], ["habilidades", "Habilidades"], ["loja", "Loja"], ["combate", "Combate"], ["dados", "Dados"], ...(mestre ? [["mesa", "Mesa"] as [Aba, string], ["biblioteca", "Biblioteca"] as [Aba, string]] : [])];

  return (
    <div className="campanha">
      <header className="topo">
        <button className="link" onClick={aoSair}>Trocar de campanha</button>
        <span className="andar" title="Andar da campanha">Andar {campanha.andar_atual}</span>
      </header>
      <h1 className="titulo-campanha">{campanha.nome}</h1>
      <main className="conteudo">
        {aba === "ficha" && <Ficha campanha={campanha} />}
        {aba === "mochila" && <Mochila campanha={campanha} />}
        {aba === "habilidades" && <Habilidades campanha={campanha} />}
        {aba === "loja" && <Loja campanha={campanha} />}
        {aba === "dados" && <Dados campanha={campanha} mestre={mestre} />}
        {aba === "combate" && <Combate campanha={campanha} mestre={mestre} />}
        {aba === "biblioteca" && mestre && <Biblioteca campanha={campanha} />}
        {aba === "mesa" && mestre && <Mesa campanha={campanha} aoMudarAndar={setAndar} />}
      </main>
      <nav className="abas" aria-label="Seções da campanha">
        {abas.map(([id, nome]) => (
          <button key={id} aria-current={aba === id ? "page" : undefined} onClick={() => setAba(id)}>{nome}</button>
        ))}
      </nav>
    </div>
  );
}
