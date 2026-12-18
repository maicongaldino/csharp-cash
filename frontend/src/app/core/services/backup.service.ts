import type { AppData } from '../../shared/models/app-data.model';
import { LIMITE_ARQUIVO_RESTAURACAO } from '../persistence/sqlite/restauracao';
import { Injectable, NgZone, OnDestroy, computed, inject, signal } from '@angular/core';
import { ACESSO_FINANCEIRO } from '../persistence/acesso-financeiro';
import {
  obterHistorico,
  obterPreferenciasBackup,
  preferenciasIniciais,
  salvarHistorico,
  salvarPreferenciasBackup,
  type PreferenciasBackup,
} from '../backup/armazenamento-destino';
import {
  selecionarDestinoBackup,
  type PastaAutorizada,
  type ResultadoSelecao,
  type SeletorDeBackup,
} from '../backup/destino-de-backup';
import {
  backupCriptografado,
  descriptografarBackup,
  LIMITE_BACKUP_CRIPTOGRAFADO,
  criarVerificadorBackup,
  criptografarBackup,
  importarSenhaBackup,
  validarChaveBackup,
} from '../backup/criptografia-backup';
import { exigirNovaSenhaBackup } from '../../shared/utils/politica-senha-backup';
import { gravarCopiaAutomatica, type ResultadoRotacao } from '../backup/rotacao-backup';
import type { EventoBackup } from '../backup/agendamento-backup';

interface ArquivoDeBackup {
  nome: string;
  tamanhoBytes: number;
  dataIso: string;
  blob: Blob;
}

@Injectable({ providedIn: 'root' })
export class BackupService implements OnDestroy {
  private readonly acesso = inject(ACESSO_FINANCEIRO);
  private readonly zona = inject(NgZone);
  private readonly _ocupado = signal(false);
  private readonly preferencias = signal(preferenciasIniciais());
  private readonly _historico = signal<EventoBackup[]>([]);
  private readonly _aviso = signal('');
  private readonly _desbloqueado = signal(false);
  private readonly _carregado = signal(false);
  private chave?: CryptoKey;
  private inicializacao?: Promise<void>;
  private intervalo?: ReturnType<typeof setInterval>;
  private filaHistorico = Promise.resolve();
  private encerrado = false;
  private ultimaRevisao: number | undefined;
  private tentarNovamenteEm = 0;
  private readonly aoAlterarVisibilidade = () => this.verificarSePendente(true);

  readonly ocupado = this._ocupado.asReadonly();
  readonly historico = this._historico.asReadonly();
  readonly aviso = this._aviso.asReadonly();
  readonly desbloqueado = this._desbloqueado.asReadonly();
  readonly carregado = this._carregado.asReadonly();
  readonly destino = computed(() => this.preferencias().destino);
  readonly automatico = computed(() => this.preferencias().automatico);
  readonly lembretes = computed(() => this.preferencias().lembretes);
  readonly senhaConfigurada = computed(() => this.preferencias().verificador !== null);
  readonly ultimoConfirmado = computed(() => this.preferencias().copias[0]?.dataIso ?? null);
  readonly precisaAtencao = computed(
    () =>
      this.carregado() &&
      this.lembretes() &&
      (!this.automatico() || !this.desbloqueado() || !this.ultimoConfirmado() || !!this.aviso()),
  );

  readonly destinoDisponivel =
    typeof (window as Window & { showDirectoryPicker?: SeletorDeBackup }).showDirectoryPicker ===
    'function';

  inicializar(): Promise<void> {
    this.inicializacao ??= this.carregarPreferencias();
    return this.inicializacao;
  }

  private async carregarPreferencias(): Promise<void> {
    try {
      const [preferencias, historico] = await Promise.all([
        obterPreferenciasBackup(),
        obterHistorico(),
      ]);
      if (this.encerrado) return;
      this.preferencias.set(preferencias);
      this._historico.set(historico);
      this._carregado.set(true);
      if (this.destinoDisponivel) {
        this.zona.runOutsideAngular(() => {
          this.intervalo = setInterval(() => this.verificarSePendente(), 60_000);
          document.addEventListener('visibilitychange', this.aoAlterarVisibilidade);
        });
        this.verificarSePendente(true);
      }
    } catch {
      this._aviso.set('Não foi possível carregar as preferências. Use o backup manual.');
    }
  }

  ngOnDestroy(): void {
    this.encerrado = true;
    this.chave = undefined;
    if (this.intervalo !== undefined) clearInterval(this.intervalo);
    document.removeEventListener('visibilitychange', this.aoAlterarVisibilidade);
  }

  /** Não há senha ou chave persistida; a mesma senha é validada a cada nova sessão. */
  desbloquear(senha: string, confirmacao: string): Promise<void> {
    return this.executarExclusivo(async () => {
      await this.inicializar();
      this.exigirPreferencias();
      const atual = this.preferencias();
      if (!atual.verificador) exigirNovaSenhaBackup(senha, confirmacao);
      const chave = await importarSenhaBackup(senha);
      if (atual.verificador) {
        await validarChaveBackup(atual.verificador, chave);
      } else {
        const verificador = await criarVerificadorBackup(chave);
        await this.salvar({ ...atual, verificador });
      }
      this.chave = chave;
      this._desbloqueado.set(true);
      this.ultimaRevisao = undefined;
    }).then(() => this.verificarSePendente(true));
  }

  bloquear(): void {
    if (this.ocupado()) return;
    this.chave = undefined;
    this._desbloqueado.set(false);
  }

  /** Reiniciar a configuração jamais apaga backups antigos. */
  redefinirProtecao(): Promise<void> {
    return this.executarExclusivo(async () => {
      this.exigirPreferencias();
      await this.salvar({ ...preferenciasIniciais(), lembretes: this.lembretes() });
      this.chave = undefined;
      this._desbloqueado.set(false);
      this.ultimaRevisao = undefined;
    });
  }

  selecionarDestino(): Promise<ResultadoSelecao> {
    return this.executarExclusivo(async () => {
      this.exigirPreferencias();
      const navegador = window as Window & { showDirectoryPicker?: SeletorDeBackup };
      const resultado = await selecionarDestinoBackup(
        navegador.showDirectoryPicker?.bind(navegador),
      );
      if (resultado.estado === 'selecionado') {
        const atual = this.preferencias();
        const mesma = atual.destino && (await atual.destino.isSameEntry(resultado.destino));
        await this.salvar({
          ...atual,
          destino: resultado.destino,
          automatico: true,
          copias: mesma ? atual.copias : [],
        });
        this.ultimaRevisao = undefined;
      }
      return resultado;
    }).then((resultado) => {
      this.verificarSePendente(true);
      return resultado;
    });
  }

  desvincularDestino(): Promise<void> {
    return this.executarExclusivo(async () => {
      this.exigirPreferencias();
      await this.salvar({ ...this.preferencias(), destino: null, automatico: false, copias: [] });
      this.ultimaRevisao = undefined;
    });
  }

  configurarAutomatico(ativo: boolean): Promise<void> {
    return this.executarExclusivo(async () => {
      this.exigirPreferencias();
      if (ativo && !this.destino()) throw new Error('Escolha uma pasta para ativar o backup.');
      await this.salvar({ ...this.preferencias(), automatico: ativo });
      this.ultimaRevisao = undefined;
    }).then(() => this.verificarSePendente(true));
  }

  configurarLembretes(ativo: boolean): Promise<void> {
    return this.executarExclusivo(async () => {
      this.exigirPreferencias();
      await this.salvar({ ...this.preferencias(), lembretes: ativo });
    });
  }

  solicitarPermissao(destino: PastaAutorizada): Promise<PermissionState> {
    return this.executarExclusivo(() => destino.requestPermission({ mode: 'readwrite' })).then(
      (permissao) => {
        if (permissao === 'granted') this.verificarSePendente(true);
        return permissao;
      },
    );
  }

  restaurar(
    arquivo: File,
    senha: string,
    aguardar: () => Promise<unknown>,
    aplicar: (dados: AppData) => void,
  ): Promise<string> {
    return this.comSnapshot(arquivo, senha, (snapshot) =>
      this.acesso.restaurar(new File([snapshot], 'restauracao.db'), aguardar, aplicar),
    );
  }

  recuperar(arquivo: File, senha: string, aplicar: (dados: AppData) => void): Promise<void> {
    return this.comSnapshot(arquivo, senha, async (snapshot) =>
      aplicar(await this.acesso.recuperar(snapshot)),
    );
  }

  private comSnapshot<T>(
    arquivo: File,
    senha: string,
    usar: (snapshot: ArrayBuffer) => Promise<T>,
  ): Promise<T> {
    return this.protegerRestauracao(async () => {
      const snapshot = await this.lerSnapshot(arquivo, senha);
      try {
        return await usar(snapshot);
      } finally {
        if (snapshot.byteLength) new Uint8Array(snapshot).fill(0);
      }
    });
  }

  private async lerSnapshot(arquivo: File, senha: string): Promise<ArrayBuffer> {
    if (arquivo.size > LIMITE_BACKUP_CRIPTOGRAFADO || arquivo.size < 100) {
      throw new Error('Selecione um backup válido com banco de até 32 MiB.');
    }
    const bytes = await arquivo.arrayBuffer();
    if (backupCriptografado(bytes))
      return descriptografarBackup(bytes, await importarSenhaBackup(senha));
    if (arquivo.size > LIMITE_ARQUIVO_RESTAURACAO) {
      throw new Error('Selecione um banco SQLite válido de até 32 MiB.');
    }
    return bytes;
  }

  /** Após restaurar, exige nova adesão para não iniciar rotação de dados recuperados automaticamente. */
  private protegerRestauracao<T>(operacao: () => Promise<T>): Promise<T> {
    return this.executarExclusivo(async () => {
      await this.inicializar();
      const resultado = await operacao();
      if (this.carregado()) {
        const preferencias = { ...this.preferencias(), automatico: false };
        this.preferencias.set(preferencias);
        await this.salvar(preferencias).catch(() => {
          this._aviso.set(
            'Backup automático pausado nesta sessão. Revise as preferências ao reabrir.',
          );
        });
      }
      this.ultimaRevisao = undefined;
      return resultado;
    });
  }

  verificarBackupAutomatico(): Promise<ResultadoRotacao> {
    return this.executarExclusivo(() => this.gravarERegistrar());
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

  /** Download manual independente da adesão ao backup automático. */
  preparar(senha: string, confirmacao: string): Promise<ArquivoDeBackup> {
    return this.executarExclusivo(async () => {
      exigirNovaSenhaBackup(senha, confirmacao);
      const chave = await importarSenhaBackup(senha);
      const snapshot = await this.acesso.exportarBackup();
      try {
        const arquivo = await criptografarBackup(snapshot, chave);
        const dataIso = new Date().toISOString();
        const nome = `csharp-cash-${dataIso.replace(/[:.]/g, '-')}.cashbackup`;
        const blob = new Blob([arquivo], { type: 'application/octet-stream' });
        return { nome, tamanhoBytes: arquivo.byteLength, dataIso, blob };
      } finally {
        new Uint8Array(snapshot).fill(0);
      }
    });
  }

  private verificarSePendente(forcar = false): void {
    if (
      this.encerrado ||
      this.ocupado() ||
      !this.automatico() ||
      this.acesso.estado() !== 'pronto' ||
      document.visibilityState !== 'visible' ||
      (!forcar &&
        (this.ultimaRevisao === this.acesso.revisaoDados() ||
          performance.now() < this.tentarNovamenteEm))
    ) {
      return;
    }
    if (!this.chave) {
      this.zona.run(() =>
        this._aviso.set('Desbloqueie o backup nesta sessão para proteger seus dados.'),
      );
      return;
    }
    this.zona.run(() => {
      void this.verificarBackupAutomatico().catch(() => undefined);
    });
  }

  private async gravarERegistrar(): Promise<ResultadoRotacao> {
    if (!this.automatico()) throw new Error('Ative o backup automático para verificar a pasta.');
    const origem = 'automatico';
    const destino = this.destino();
    const chave = this.chave;
    if (!destino || !chave) throw new Error('Escolha uma pasta e desbloqueie o backup.');
    const revisao = this.acesso.revisaoDados();
    this.tentarNovamenteEm = 0;
    try {
      if ((await destino.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        await this.registrarEvento({
          origem,
          estado: 'sem_permissao',
          dataIso: new Date().toISOString(),
        });
        this._aviso.set('Autorize novamente a pasta de backup.');
        this.ultimaRevisao = revisao;
        return { estado: 'sem_permissao' };
      }
      const snapshot = await this.acesso.exportarBackup();
      try {
        const resultado = await gravarCopiaAutomatica(
          destino,
          snapshot,
          chave,
          this.preferencias().copias,
          (copias) => this.salvar({ ...this.preferencias(), copias }),
        );
        if (resultado.estado === 'gravado') {
          await this.registrarEvento({
            nome: resultado.copia.nome,
            origem,
            estado: 'gravado',
            dataIso: resultado.copia.dataIso,
          });
          if (resultado.aviso) this._aviso.set(resultado.aviso);
        } else if (resultado.estado === 'sem_alteracao') {
          if (resultado.aviso) this._aviso.set(resultado.aviso);
        } else if (resultado.estado === 'sem_permissao') {
          await this.registrarEvento({
            origem,
            estado: 'sem_permissao',
            dataIso: new Date().toISOString(),
          });
          this._aviso.set('Autorize novamente a pasta de backup.');
        }
        this.ultimaRevisao = revisao;
        return resultado;
      } finally {
        new Uint8Array(snapshot).fill(0);
      }
    } catch (erro) {
      this._aviso.set('Não foi possível concluir a proteção. Confira a pasta e o histórico.');
      this.ultimaRevisao = undefined;
      this.tentarNovamenteEm = performance.now() + 5 * 60_000;
      await this.registrarEvento({ origem, estado: 'falha', dataIso: new Date().toISOString() });
      throw erro;
    }
  }

  private exigirPreferencias(): void {
    if (!this.carregado()) throw new Error('Não foi possível carregar as preferências de backup.');
  }

  private async salvar(preferencias: PreferenciasBackup): Promise<void> {
    await salvarPreferenciasBackup(preferencias);
    this.preferencias.set(preferencias);
  }

  private registrarEvento(evento: EventoBackup): Promise<void> {
    const tarefa = this.filaHistorico.then(async () => {
      if (!this.carregado()) throw new Error('Histórico não carregado.');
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
