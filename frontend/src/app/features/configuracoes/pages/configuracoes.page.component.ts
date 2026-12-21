import { NotificacoesService } from '../../../core/services/notificacoes.service';
import { PainelComponent } from '../../../design-system/components/painel/painel.component';
import { TemaService } from '../../../core/services/tema.service';
import { MovimentoService } from '../../../core/services/movimento.service';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  DATA_BUILD_APLICACAO,
  EXIBIR_METADADOS_TECNICOS,
  METADADOS_BUILD,
  VERSAO_APLICACAO,
} from '../../../core/versao-aplicacao';
import { toSignal } from '@angular/core/rxjs-interop';
import { SeletorArquivoComponent } from '../../../design-system/components/seletor-arquivo/seletor-arquivo.component';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import {
  Component,
  OnDestroy,
  inject,
  signal,
  viewChild,
  ChangeDetectionStrategy,
  computed,
} from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { AppStateService } from '../../../core/services/app-state.service';
import { SessaoService } from '../../../core/auth/sessao.service';
import { SincronizacaoService } from '../../../core/sync/sincronizacao.service';
import { AvisosService } from '../../../core/services/avisos.service';
import { InstalacaoPwaService } from '../../../core/services/instalacao-pwa.service';
import { BackupService } from '../../../core/services/backup.service';
import { CopiasSegurancaComponent } from '../../../shared/components/copias-seguranca/copias-seguranca.component';
import { DestinoBackupComponent } from '../components/destino-backup/destino-backup.component';
import { DiagnosticoArmazenamentoComponent } from '../components/diagnostico-armazenamento/diagnostico-armazenamento.component';
import { SenhaBackupComponent } from '../../../shared/components/senha-backup/senha-backup.component';
import { novaSenhaBackupValida } from '../../../shared/utils/politica-senha-backup';
import { backupCriptografado } from '../../../core/backup/criptografia-backup';

interface BackupPreparado {
  nome: string;
  url: SafeUrl;
}

@Component({
  selector: 'app-configuracoes-page',
  imports: [
    CabecalhoPaginaComponent,
    PainelComponent,
    RouterLink,
    SeletorArquivoComponent,
    BotaoComponent,
    DialogoConfirmacaoComponent,
    DestinoBackupComponent,
    SenhaBackupComponent,
    CopiasSegurancaComponent,
    DiagnosticoArmazenamentoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './configuracoes.page.component.html',
})
export class ConfiguracoesPageComponent implements OnDestroy {
  readonly versao = VERSAO_APLICACAO;
  readonly build = METADADOS_BUILD;
  readonly exibirMetadadosTecnicos = EXIBIR_METADADOS_TECNICOS;
  readonly dataBuild = DATA_BUILD_APLICACAO;
  private readonly backup = inject(BackupService);
  private readonly estado = inject(AppStateService);
  private readonly router = inject(Router);
  private readonly avisos = inject(AvisosService);
  readonly sessao = inject(SessaoService);
  readonly sincronizacao = inject(SincronizacaoService);
  readonly confirmacao = viewChild(DialogoConfirmacaoComponent);
  readonly tema = inject(TemaService);
  readonly movimento = inject(MovimentoService);
  readonly notificacoes = inject(NotificacoesService);
  readonly categoriasNotificacao = [
    { id: 'fixos', nome: 'Contas recorrentes', descricao: 'Vencimentos e pagamentos.' },
    { id: 'planejamento', nome: 'Objetivos', descricao: 'Progresso e conquistas das metas.' },
    { id: 'transacoes', nome: 'Comparação de gastos', descricao: 'Variações nas despesas.' },
  ] as const;
  readonly instalacao = inject(InstalacaoPwaService);
  readonly secoes = this.sessao.modoAutenticado
    ? ([
        { id: 'conta', nome: 'Conta' },
        { id: 'aparencia', nome: 'Aparência' },
        { id: 'notificacoes', nome: 'Notificações' },
        { id: 'sobre', nome: 'Sobre' },
      ] as const)
    : ([
        { id: 'backup-dados', nome: 'Backup' },
        { id: 'restaurar-dados', nome: 'Restaurar' },
        { id: 'aparencia', nome: 'Aparência' },
        { id: 'notificacoes', nome: 'Notificações' },
        { id: 'sobre', nome: 'Sobre' },
      ] as const);
  private readonly fragmento = toSignal(inject(ActivatedRoute).fragment);
  readonly secaoAtiva = computed(() => {
    const padrao = this.sessao.modoAutenticado ? 'conta' : 'backup-dados';
    return (
      this.secoes.find((secao) => secao.id === this.fragmento())?.id ??
      (this.fragmento() === 'instalar-aplicativo' ? 'sobre' : padrao)
    );
  });
  readonly backupOcupado = this.backup.ocupado;
  readonly restaurando = signal(false);
  readonly arquivoRestauracao = signal<File | null>(null);
  readonly confirmaRestauracao = signal(false);
  readonly senhaRestauracao = signal('');
  readonly jornadaBackupAberta = signal(false);
  readonly senhaBackup = signal('');
  readonly confirmacaoSenhaBackup = signal('');
  readonly senhaBackupValida = computed(() =>
    novaSenhaBackupValida(this.senhaBackup(), this.confirmacaoSenhaBackup()),
  );
  readonly restauracaoCriptografada = signal(false);
  readonly verificandoArquivo = signal(false);
  readonly erroRestauracao = signal('');
  readonly mensagemRestauracao = signal('');
  private readonly sanitizer = inject(DomSanitizer);
  private urlBackup?: string;
  private destruido = false;
  readonly preparando = signal(false);
  readonly arquivo = signal<BackupPreparado | null>(null);
  readonly mensagem = signal('');
  readonly erro = signal('');

  abrirJornadaBackup(): void {
    if (this.preparando() || this.restaurando() || this.backupOcupado()) return;
    this.senhaBackup.set('');
    this.confirmacaoSenhaBackup.set('');
    this.erro.set('');
    this.mensagem.set('');
    this.liberarArquivo();
    this.jornadaBackupAberta.set(true);
  }

  fecharJornadaBackup(): void {
    if (this.preparando() || this.backupOcupado()) return;
    this.senhaBackup.set('');
    this.confirmacaoSenhaBackup.set('');
    this.jornadaBackupAberta.set(false);
  }

  async prepararBackup(): Promise<void> {
    if (
      !this.jornadaBackupAberta() ||
      !this.senhaBackupValida() ||
      this.preparando() ||
      this.restaurando() ||
      this.backupOcupado()
    ) {
      return;
    }
    this.preparando.set(true);
    this.mensagem.set('');
    this.erro.set('');
    this.liberarArquivo();

    try {
      const resultado = await this.backup.preparar(
        this.senhaBackup(),
        this.confirmacaoSenhaBackup(),
      );
      if (this.destruido) return;

      this.urlBackup = URL.createObjectURL(resultado.blob);
      // A URL é criada exclusivamente a partir do snapshot local, nunca de entrada externa.
      this.arquivo.set({
        nome: resultado.nome,
        url: this.sanitizer.bypassSecurityTrustUrl(this.urlBackup),
      });
      this.mensagem.set('Backup pronto. Baixe a cópia gerada para guardá-la fora do navegador.');
    } catch (erro) {
      if (!this.destruido) {
        this.erro.set(erro instanceof Error ? erro.message : 'Não foi possível gerar o backup.');
      }
    } finally {
      this.senhaBackup.set('');
      this.confirmacaoSenhaBackup.set('');
      this.preparando.set(false);
    }
  }

  informarDownloadSolicitado(): void {
    const arquivo = this.arquivo();
    if (!arquivo) return;
    this.mensagem.set(`Download solicitado: ${arquivo.nome}. Confira o arquivo nos downloads.`);
    void this.backup.registrarDownloadSolicitado(arquivo.nome);
  }

  async selecionarRestauracao(arquivo: File | null): Promise<void> {
    this.arquivoRestauracao.set(arquivo);
    this.senhaRestauracao.set('');
    this.confirmaRestauracao.set(false);
    this.erroRestauracao.set('');
    this.mensagemRestauracao.set('');
    this.restauracaoCriptografada.set(arquivo?.name.toLowerCase().endsWith('.cashbackup') ?? false);
    this.verificandoArquivo.set(!!arquivo);
    if (!arquivo) return;
    try {
      const cabecalho = await arquivo.slice(0, 8).arrayBuffer();
      if (this.arquivoRestauracao() === arquivo && backupCriptografado(cabecalho)) {
        this.restauracaoCriptografada.set(true);
      }
    } catch {
      if (this.arquivoRestauracao() === arquivo) {
        this.erroRestauracao.set('Não foi possível ler o arquivo.');
      }
    } finally {
      if (this.arquivoRestauracao() === arquivo) this.verificandoArquivo.set(false);
    }
  }

  async restaurar(): Promise<void> {
    const arquivo = this.arquivoRestauracao();
    if (
      !arquivo ||
      !this.confirmaRestauracao() ||
      this.verificandoArquivo() ||
      this.restaurando() ||
      this.backupOcupado() ||
      this.preparando()
    ) {
      return;
    }

    this.restaurando.set(true);
    this.erroRestauracao.set('');
    this.mensagemRestauracao.set('');
    this.liberarArquivo();
    try {
      const seguranca = await this.estado.restaurar(arquivo, this.senhaRestauracao());
      this.arquivoRestauracao.set(null);
      this.confirmaRestauracao.set(false);
      this.mensagemRestauracao.set(`Banco restaurado. Cópia de segurança: ${seguranca}.`);
    } catch (erro) {
      this.erroRestauracao.set(
        erro instanceof Error ? erro.message : 'Não foi possível restaurar o banco.',
      );
    } finally {
      this.senhaRestauracao.set('');
      this.restaurando.set(false);
    }
  }

  async sairDestDispositivo(): Promise<void> {
    if (!this.sessao.modoAutenticado || this.sessao.ocupado()) return;
    try {
      await this.sessao.sair(false);
      await this.router.navigateByUrl('/entrar');
    } catch (erro) {
      this.avisos.erro(
        erro instanceof Error ? erro.message : 'Não foi possível encerrar a sessão.',
      );
    }
  }

  confirmarSaidaGlobal(): void {
    if (!this.sessao.modoAutenticado || this.sessao.ocupado()) return;
    this.confirmacao()?.abrir({
      titulo: 'Sair de todos os dispositivos?',
      descricao:
        'Todas as sessões ativas serão encerradas no servidor. Será necessário entrar novamente em cada dispositivo.',
      acao: 'Sair de todos',
      destrutiva: true,
      executar: async () => {
        try {
          await this.sessao.sair(true);
          await this.router.navigateByUrl('/entrar');
        } catch (erro) {
          this.avisos.erro(
            erro instanceof Error ? erro.message : 'Não foi possível encerrar todas as sessões.',
          );
        }
      },
    });
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.senhaBackup.set('');
    this.confirmacaoSenhaBackup.set('');
    this.senhaRestauracao.set('');
    this.liberarArquivo();
  }

  private liberarArquivo(): void {
    if (this.urlBackup) URL.revokeObjectURL(this.urlBackup);
    this.urlBackup = undefined;
    this.arquivo.set(null);
  }
}
