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

type RespostaComSucesso = Extract<RespostaSqlite, { sucesso: true }>;

interface RequisicaoPendente {
  resolver: (resposta: RespostaComSucesso) => void;
  rejeitar: (erro: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

export class ErroSqlite extends Error {
  constructor(
    readonly codigo: 'ocupado' | 'falha' | 'corrompido',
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
    private readonly aoInterromper?: (mensagem: string) => void,
    private readonly aoAlterarDados?: () => void,
  ) {
    worker.onmessage = (evento: MessageEvent<RespostaSqlite>) => {
      const resposta = evento.data;
      const pendente = this.pendentes.get(resposta.id);
      if (!pendente) return;

      this.pendentes.delete(resposta.id);
      clearTimeout(pendente.timeout);

      if (resposta.sucesso) pendente.resolver(resposta);
      else pendente.rejeitar(new ErroSqlite(resposta.codigo, resposta.mensagem));
    };

    worker.onerror = () => this.interromper('Não foi possível executar o Worker do banco.');
    worker.onmessageerror = () => this.interromper('Resposta inválida do Worker do banco.');
  }

  async inicializar(): Promise<void> {
    await this.enviar({ tipo: 'inicializar', urlModulo: this.urlModulo });
  }

  async consultar(comando: ComandoSql): Promise<LinhaSql[]> {
    const resposta = await this.enviar({ tipo: 'consultar', comando });
    return resposta.linhas;
  }

  async exportarBackup(): Promise<ArrayBuffer> {
    const resposta = await this.enviar({ tipo: 'exportarBackup' });
    if (!(resposta.arquivo instanceof ArrayBuffer) || resposta.arquivo.byteLength === 0) {
      throw new Error('O Worker não retornou um arquivo de backup válido.');
    }
    return resposta.arquivo;
  }

  async criarBackupSeguranca(): Promise<string> {
    const resposta = await this.enviar({ tipo: 'criarBackupSeguranca' });
    if (!resposta.copiaSeguranca) {
      throw new Error('Não foi possível confirmar a cópia de segurança.');
    }
    return resposta.copiaSeguranca;
  }

  async restaurar(arquivo: ArrayBuffer): Promise<string> {
    const resposta = await this.enviar({ tipo: 'restaurar', arquivo });
    if (!resposta.copiaSeguranca) {
      throw new Error('A restauração não retornou a confirmação esperada.');
    }
    this.aoAlterarDados?.();
    return resposta.copiaSeguranca;
  }

  async recuperar(arquivo: ArrayBuffer): Promise<void> {
    await this.enviar({ tipo: 'recuperar', urlModulo: this.urlModulo, arquivo });
    this.aoAlterarDados?.();
  }

  async executar(comandos: ComandoSql[]): Promise<void> {
    await this.enviar({ tipo: 'executar', comandos });
    this.aoAlterarDados?.();
  }

  async encerrar(): Promise<void> {
    if (this.encerrado) return;
    try {
      await this.enviar({ tipo: 'encerrar' });
    } finally {
      this.interromper('Conexão com o banco encerrada.', false);
    }
  }

  private enviar(operacao: Operacao): Promise<RespostaComSucesso> {
    if (this.encerrado) {
      return Promise.reject(new ErroSqlite('falha', 'A conexão com o banco está encerrada.'));
    }

    const id = ++this.sequencia;
    return new Promise((resolver, rejeitar) => {
      const timeout = setTimeout(
        () => {
          this.interromper('O banco não respondeu. Reabra a aplicação antes de tentar novamente.');
        },
        operacao.tipo === 'restaurar' || operacao.tipo === 'recuperar' ? 120_000 : 30_000,
      );

      this.pendentes.set(id, { resolver, rejeitar, timeout });

      try {
        const transferiveis =
          operacao.tipo === 'restaurar' || operacao.tipo === 'recuperar' ? [operacao.arquivo] : [];
        this.worker.postMessage({ ...operacao, id }, transferiveis);
      } catch {
        this.interromper('Não foi possível enviar a operação ao banco.');
      }
    });
  }

  private interromper(mensagem: string, notificar = true): void {
    if (this.encerrado) return;
    this.encerrado = true;
    this.worker.terminate();
    for (const pendente of this.pendentes.values()) {
      clearTimeout(pendente.timeout);
      pendente.rejeitar(new ErroSqlite('falha', mensagem));
    }
    this.pendentes.clear();
    if (notificar) this.aoInterromper?.(mensagem);
  }
}
