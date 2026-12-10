export interface Entrada {
  id: string;
  chave: string;
  nome: string;
  publico: boolean;
  dados: Record<string, any>;
}

export interface PropsEditor {
  campanha: { id: string; andar_atual: number };
  inicial?: Entrada;
  aoSalvar: (nome: string, dados: Record<string, unknown>, publico: boolean, inicial?: Entrada) => Promise<void>;
  aoCancelar: () => void;
}

export function Rodape({ erros, ocupado, aoSalvar, aoCancelar }: { erros: string[]; ocupado: boolean; aoSalvar: () => void; aoCancelar: () => void }) {
  return (
    <>
      {erros.map((e) => <p key={e} className="erro" role="alert">{e}</p>)}
      <div className="duplo">
        <button className="secundario" onClick={aoCancelar} disabled={ocupado}>Cancelar</button>
        <button className="primario" onClick={aoSalvar} disabled={ocupado}>Salvar</button>
      </div>
    </>
  );
}
