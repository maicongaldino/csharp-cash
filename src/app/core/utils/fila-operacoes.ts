/** Serializa operações por consumidor sem bloquear a fila após uma falha. */
export class FilaOperacoes {
  private pendencias = Promise.resolve();

  executar<T>(operacao: () => Promise<T>): Promise<T> {
    const resultado = this.pendencias.then(operacao);
    this.pendencias = resultado.then(
      () => undefined,
      () => undefined,
    );
    return resultado;
  }

  aguardarPendencias(): Promise<void> {
    return this.pendencias;
  }
}
