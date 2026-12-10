/** Erro de regra ou de permissão, com o status HTTP que a função deve devolver. */
export class ErroRegra extends Error {
  status: number;
  detalhes?: unknown;
  constructor(status: number, mensagem: string, detalhes?: unknown) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}
