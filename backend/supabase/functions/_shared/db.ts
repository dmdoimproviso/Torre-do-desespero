/**
 * Acesso a dados mínimo que os serviços usam. A implementação real (Supabase) fica em
 * db_supabase.ts; os testes usam um banco em memória com a mesma interface.
 */
export type Quem = "servidor" | "usuario";

export interface Db {
  obter<T>(tabela: string, valor: string, pk?: string): Promise<T | null>;
  listar<T>(tabela: string, filtro?: Record<string, unknown>): Promise<T[]>;
  inserir<T>(tabela: string, linha: Record<string, unknown>): Promise<T>;
  atualizar(tabela: string, valor: string, patch: Record<string, unknown>, pk?: string): Promise<void>;
  excluir(tabela: string, valor: string, pk?: string): Promise<void>;
  upsert(tabela: string, linha: Record<string, unknown>, conflito: string[]): Promise<void>;
  /** "servidor" usa a chave de serviço; "usuario" repassa o JWT de quem chamou (auth.uid() válido). */
  rpc<T>(nome: string, args: Record<string, unknown>, como?: Quem): Promise<T>;
}
