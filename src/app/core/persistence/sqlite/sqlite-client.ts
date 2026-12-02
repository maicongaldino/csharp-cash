import type {
  ComandoSql,
  LinhaSql,
  RequisicaoSqlite,
  RespostaSqlite,
} from './sqlite-protocol.model';

type Operacao = RequisicaoSqlite extends infer R
  ? R extends RequisicaoSqlite
    ? Omit<R, 'id'>
    : never
  : never;

interface RequisicaoPendente {
  resolver: (linhas: LinhaSql[]) => void;
  rejeitar: (erro: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

export class ErroSqlite extends Error {
  constructor(
    readonly codigo: 'ocupado' | 'falha',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroSqlite';
  }
}

/** Controla a comunicação com um Worker exclusivo do banco. */
export class SqliteClient {
  private readonly pendentes = new Map<number, RequisicaoPendente>();
  private sequencia = 0;
  private encerrado = false;

  constructor(
    private readonly worker: Worker,
    private readonly urlModulo: string,
  ) {
    worker.onmessage = (evento: MessageEvent<RespostaSqlite>) => {
      const resposta = evento.data;
      const pendente = this.pendentes.get(resposta.id);
      if (!pendente) return;

      this.pendentes.delete(resposta.id);
      clearTimeout(pendente.timeout);

      if (resposta.sucesso) pendente.resolver(resposta.linhas);
      else pendente.rejeitar(new ErroSqlite(resposta.codigo, resposta.mensagem));
    };

    worker.onerror = () => this.interromper('Não foi possível executar o Worker do banco.');
    worker.onmessageerror = () => this.interromper('Resposta inválida do Worker do banco.');
  }

  async inicializar(): Promise<void> {
    await this.enviar({ tipo: 'inicializar', urlModulo: this.urlModulo });
  }

  consultar(comando: ComandoSql): Promise<LinhaSql[]> {
    return this.enviar({ tipo: 'consultar', comando });
  }

  async executar(comandos: ComandoSql[]): Promise<void> {
    await this.enviar({ tipo: 'executar', comandos });
  }

  async encerrar(): Promise<void> {
    if (this.encerrado) return;
    try {
      await this.enviar({ tipo: 'encerrar' });
    } finally {
      this.interromper('Conexão com o banco encerrada.');
    }
  }

  private enviar(operacao: Operacao): Promise<LinhaSql[]> {
    if (this.encerrado) {
      return Promise.reject(new ErroSqlite('falha', 'A conexão com o banco está encerrada.'));
    }

    const id = ++this.sequencia;
    return new Promise((resolver, rejeitar) => {
      const timeout = setTimeout(() => {
        this.interromper('O banco não respondeu. Reabra a aplicação antes de tentar novamente.');
      }, 30000);

      this.pendentes.set(id, { resolver, rejeitar, timeout });

      try {
        this.worker.postMessage({ ...operacao, id });
      } catch {
        this.interromper('Não foi possível enviar a operação ao banco.');
      }
    });
  }

  private interromper(mensagem: string): void {
    this.encerrado = true;
    this.worker.terminate();
    for (const pendente of this.pendentes.values()) {
      clearTimeout(pendente.timeout);
      pendente.rejeitar(new ErroSqlite('falha', mensagem));
    }
    this.pendentes.clear();
  }
}
