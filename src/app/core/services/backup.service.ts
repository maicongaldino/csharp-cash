import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { SqliteService } from '../persistence/sqlite/sqlite.service';
import {
  obterAgendamento,
  obterDestino,
  obterHistorico,
  removerDestino,
  salvarAgendamento,
  salvarDestino,
  salvarHistorico,
} from '../backup/armazenamento-destino';
import {
  selecionarDestinoBackup,
  type DestinoAutorizado,
  type ResultadoSelecao,
  type SeletorDeBackup,
} from '../backup/destino-de-backup';
import { gravarBackupExterno, type ResultadoGravacao } from '../backup/gravacao-externa';
import {
  AGENDAMENTO_DESATIVADO,
  agendarBackup,
  backupPendente,
  type AgendamentoBackup,
  type EventoBackup,
  type IntervaloBackup,
} from '../backup/agendamento-backup';

export interface ArquivoDeBackup {
  nome: string;
  tamanhoBytes: number;
  dataIso: string;
  blob: Blob;
}

@Injectable({ providedIn: 'root' })
export class BackupService implements OnDestroy {
  private readonly sqlite = inject(SqliteService);
  private readonly zona = inject(NgZone);
  private readonly _ocupado = signal(false);
  private readonly _agendamento = signal<AgendamentoBackup>(AGENDAMENTO_DESATIVADO);
  private readonly _historico = signal<EventoBackup[]>([]);
  private readonly _aviso = signal('');
  private inicializacao?: Promise<void>;
  private intervalo?: ReturnType<typeof setInterval>;
  private filaHistorico = Promise.resolve();
  private preferenciasCarregadas = false;
  private encerrado = false;
  private readonly aoAlterarVisibilidade = () => this.verificarSePendente();

  readonly ocupado = this._ocupado.asReadonly();
  readonly agendamento = this._agendamento.asReadonly();
  readonly historico = this._historico.asReadonly();
  readonly aviso = this._aviso.asReadonly();

  readonly destinoDisponivel =
    typeof (window as Window & { showSaveFilePicker?: SeletorDeBackup }).showSaveFilePicker ===
    'function';

  /** Inicia após hidratação do banco; não mantém o Angular instável por causa do timer. */
  inicializar(): Promise<void> {
    this.inicializacao ??= this.carregarPreferencias();
    return this.inicializacao;
  }

  private async carregarPreferencias(): Promise<void> {
    try {
      const [agendamento, historico] = await Promise.all([obterAgendamento(), obterHistorico()]);
      if (this.encerrado) return;
      this._agendamento.set(agendamento);
      this._historico.set(historico);
      this.preferenciasCarregadas = true;

      if (this.destinoDisponivel) {
        this.zona.runOutsideAngular(() => {
          this.intervalo = setInterval(() => this.verificarSePendente(), 60_000);
          document.addEventListener('visibilitychange', this.aoAlterarVisibilidade);
        });
        this.verificarSePendente();
      }
    } catch {
      this._aviso.set(
        'Não foi possível carregar as preferências de backup. Use o download manual.',
      );
    }
  }

  ngOnDestroy(): void {
    this.encerrado = true;
    if (this.intervalo !== undefined) clearInterval(this.intervalo);
    document.removeEventListener('visibilitychange', this.aoAlterarVisibilidade);
  }

  obterDestino(): Promise<DestinoAutorizado | null> {
    return obterDestino();
  }

  /** Abre o seletor antes de qualquer await que possa consumir a ativação. */
  selecionarDestino(): Promise<ResultadoSelecao> {
    return this.executarExclusivo(async () => {
      const navegador = window as Window & { showSaveFilePicker?: SeletorDeBackup };
      const resultado = await selecionarDestinoBackup(
        navegador.showSaveFilePicker?.bind(navegador),
      );
      if (resultado.estado === 'selecionado') {
        await this.atualizarAgendamento(AGENDAMENTO_DESATIVADO);
        await salvarDestino(resultado.destino);
      }
      return resultado;
    });
  }

  desvincularDestino(): Promise<void> {
    return this.executarExclusivo(async () => {
      await this.atualizarAgendamento(AGENDAMENTO_DESATIVADO);
      await removerDestino();
    });
  }

  /** A solicitação de permissão exige uma ação explícita do usuário. */
  solicitarPermissao(destino: DestinoAutorizado): Promise<PermissionState> {
    return this.executarExclusivo(() => destino.requestPermission({ mode: 'readwrite' }));
  }

  configurarAgendamento(intervaloDias: IntervaloBackup): Promise<void> {
    return this.executarExclusivo(async () => {
      if (!this.preferenciasCarregadas) {
        throw new Error('As preferências de backup não foram carregadas.');
      }
      if (intervaloDias !== 0) {
        const destino = await obterDestino();
        if (!destino || (await destino.queryPermission({ mode: 'readwrite' })) !== 'granted') {
          throw new Error('Autorize o arquivo antes de ativar o backup automático.');
        }
      }
      await this.atualizarAgendamento(agendarBackup(intervaloDias, Date.now()));
    });
  }

  /** Impede que a automação sobrescreva o arquivo externo durante ou após restauração. */
  protegerRestauracao<T>(operacao: () => Promise<T>): Promise<T> {
    return this.executarExclusivo(async () => {
      await this.inicializar();
      await this.atualizarAgendamento(AGENDAMENTO_DESATIVADO);
      return operacao();
    });
  }

  gravarNoDestino(): Promise<ResultadoGravacao> {
    return this.executarExclusivo(() => this.gravarERegistrar('manual'));
  }

  async registrarDownloadSolicitado(nome: string): Promise<void> {
    await this.inicializar();
    await this.registrarEvento({
      nome,
      origem: 'download',
      estado: 'download_solicitado',
      dataIso: new Date().toISOString(),
    });
  }

  /** Prepara uma cópia íntegra do banco para download ou gravação externa. */
  async preparar(): Promise<ArquivoDeBackup> {
    const arquivo = await this.sqlite.exportarBackup();
    const dataIso = new Date().toISOString();
    const nome = `csharp-cash-${dataIso.replace(/[:.]/g, '-')}.db`;
    const blob = new Blob([arquivo], { type: 'application/octet-stream' });
    return { nome, tamanhoBytes: arquivo.byteLength, dataIso, blob };
  }

  private verificarSePendente(): void {
    if (
      this.encerrado ||
      this.ocupado() ||
      this.sqlite.estado() !== 'pronto' ||
      document.visibilityState !== 'visible' ||
      !backupPendente(this.agendamento(), Date.now())
    ) {
      return;
    }

    this.zona.run(() => {
      void this.executarExclusivo(() => this.gravarERegistrar('automatico')).catch(() => {
        if (!this.aviso()) {
          this._aviso.set('Backup automático interrompido. Verifique o histórico e o destino.');
        }
      });
    });
  }

  private async gravarERegistrar(origem: 'manual' | 'automatico'): Promise<ResultadoGravacao> {
    const intervaloDias = this.agendamento().intervaloDias;
    let nome: string | undefined;

    try {
      // Reserva a execução desativando o agendamento antes de escrever.
      // Se a aplicação fechar durante a operação, não repetirá a escrita automaticamente.
      if (intervaloDias !== 0) {
        await this.atualizarAgendamento(AGENDAMENTO_DESATIVADO);
      }

      const destino = await obterDestino();
      nome = destino?.name;
      const resultado = await gravarBackupExterno(destino, () => this.preparar());
      await this.registrarEvento({
        nome,
        origem,
        estado: resultado.estado,
        dataIso: new Date().toISOString(),
      });

      if (resultado.estado === 'gravado' && intervaloDias !== 0) {
        try {
          await this.atualizarAgendamento(agendarBackup(intervaloDias, Date.now()));
        } catch {
          this._aviso.set(
            'Backup gravado, mas não foi possível reagendar. Ative a frequência novamente.',
          );
        }
      } else if (resultado.estado !== 'gravado' && origem === 'automatico') {
        this._aviso.set('Backup automático interrompido. Autorize ou escolha novamente o destino.');
      }

      return resultado;
    } catch (erro) {
      this._agendamento.set(AGENDAMENTO_DESATIVADO);
      try {
        await salvarAgendamento(AGENDAMENTO_DESATIVADO);
      } catch {
        this._aviso.set('Não foi possível salvar a desativação. Revise a frequência ao reabrir.');
      }
      await this.registrarEvento({
        nome,
        origem,
        estado: 'falha',
        dataIso: new Date().toISOString(),
      });
      throw erro;
    }
  }

  private async atualizarAgendamento(agendamento: AgendamentoBackup): Promise<void> {
    await salvarAgendamento(agendamento);
    this._agendamento.set(agendamento);
  }

  private registrarEvento(evento: EventoBackup): Promise<void> {
    const tarefa = this.filaHistorico.then(async () => {
      if (!this.preferenciasCarregadas) throw new Error('Histórico não carregado.');
      const eventos = [evento, ...this.historico()].slice(0, 20);
      await salvarHistorico(eventos);
      this._historico.set(eventos);
    });

    this.filaHistorico = tarefa.catch(() => {
      this._aviso.set('Não foi possível registrar o histórico. Confira o arquivo de backup.');
    });
    return this.filaHistorico;
  }

  private async executarExclusivo<T>(operacao: () => Promise<T>): Promise<T> {
    if (this.ocupado()) throw new Error('Já existe uma operação de backup em andamento.');
    this._ocupado.set(true);
    this._aviso.set('');
    try {
      return await operacao();
    } finally {
      this._ocupado.set(false);
    }
  }
}
