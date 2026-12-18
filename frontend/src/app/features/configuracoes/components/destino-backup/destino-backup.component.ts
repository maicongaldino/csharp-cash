import {
  Component,
  computed,
  effect,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { BackupService } from '../../../../core/services/backup.service';
import type { EventoBackup } from '../../../../core/backup/agendamento-backup';
import { BotaoComponent } from '../../../../design-system/components/botao/botao.component';
import { SenhaBackupComponent } from '../../../../shared/components/senha-backup/senha-backup.component';
import { novaSenhaBackupValida } from '../../../../shared/utils/politica-senha-backup';
import { DialogoAdaptativoComponent } from '../../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';

@Component({
  selector: 'app-destino-backup',
  imports: [BotaoComponent, DatePipe, DialogoAdaptativoComponent, SenhaBackupComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './destino-backup.component.html',
})
export class DestinoBackupComponent {
  private readonly backup = inject(BackupService);
  readonly disponivel = this.backup.destinoDisponivel;
  readonly destino = this.backup.destino;
  readonly automatico = this.backup.automatico;
  readonly lembretes = this.backup.lembretes;
  readonly carregado = this.backup.carregado;
  readonly desbloqueado = this.backup.desbloqueado;
  readonly senhaConfigurada = this.backup.senhaConfigurada;
  readonly ultimoConfirmado = this.backup.ultimoConfirmado;
  readonly historico = this.backup.historico;
  readonly aviso = this.backup.aviso;
  readonly protecaoAberta = signal(false);
  readonly senha = signal('');
  readonly confirmacao = signal('');
  readonly senhaValida = computed(() =>
    this.senhaConfigurada()
      ? this.senha().length >= 12 && this.senha().length <= 1024
      : novaSenhaBackupValida(this.senha(), this.confirmacao()),
  );
  readonly mensagem = signal('');
  readonly erro = signal('');
  readonly confirmarRedefinicao = signal(false);
  readonly redefinicaoAberta = signal(false);
  private readonly operando = signal(false);
  readonly ocupado = computed(() => this.operando() || this.backup.ocupado());
  readonly permissao = signal<PermissionState>('prompt');

  constructor() {
    effect(() => {
      if (this.aviso() && this.historico()[0]?.estado === 'sem_permissao') {
        this.permissao.set('prompt');
      }
    });
    void this.backup
      .inicializar()
      .then(() => this.atualizarPermissao())
      .catch(() => {
        this.erro.set('Não foi possível consultar a autorização da pasta.');
      });
  }

  async selecionar(): Promise<void> {
    await this.executar(async () => {
      const resultado = await this.backup.selecionarDestino();
      if (resultado.estado === 'cancelado') {
        this.mensagem.set('Seleção cancelada. A pasta anterior foi mantida.');
      } else if (resultado.estado === 'indisponivel') {
        this.erro.set('Este navegador não permite vincular pastas. Use o backup manual.');
      } else {
        await this.atualizarPermissao();
        this.mensagem.set('Pasta vinculada. Desbloqueie a proteção para gravar os backups.');
      }
    });
  }

  abrirProtecao(): void {
    if (this.ocupado() || !this.destino() || this.desbloqueado()) return;
    this.senha.set('');
    this.confirmacao.set('');
    this.erro.set('');
    this.protecaoAberta.set(true);
  }

  fecharProtecao(): void {
    if (this.ocupado()) return;
    this.senha.set('');
    this.confirmacao.set('');
    this.protecaoAberta.set(false);
  }

  async desbloquear(): Promise<void> {
    if (!this.protecaoAberta() || !this.senhaValida()) return;
    await this.executar(async () => {
      try {
        await this.backup.desbloquear(this.senha(), this.confirmacao());
        this.mensagem.set('Proteção desbloqueada nesta sessão.');
      } finally {
        this.senha.set('');
        this.confirmacao.set('');
      }
    });
  }

  bloquear(): void {
    this.backup.bloquear();
    this.senha.set('');
    this.confirmacao.set('');
  }

  async autorizar(): Promise<void> {
    const destino = this.destino();
    if (!destino) return;
    await this.executar(async () => {
      this.permissao.set(await this.backup.solicitarPermissao(destino));
      this.mensagem.set(
        this.permissao() === 'granted' ? 'Permissão concedida.' : 'Permissão não concedida.',
      );
    });
  }

  async gravar(): Promise<void> {
    await this.executar(async () => {
      const resultado = await this.backup.verificarBackupAutomatico();
      if (resultado.estado === 'gravado') {
        this.mensagem.set('Backup gravado e conferido: ' + resultado.copia.nome + '.');
      } else if (resultado.estado === 'sem_alteracao') {
        this.mensagem.set('O backup já está atualizado.');
      } else {
        this.permissao.set('prompt');
        this.erro.set('Autorize novamente a pasta antes de gravar.');
      }
    });
  }

  async desvincular(): Promise<void> {
    await this.executar(async () => {
      await this.backup.desvincularDestino();
      this.permissao.set('prompt');
      this.mensagem.set('Pasta desvinculada. Seus arquivos foram mantidos.');
    });
  }

  async alternarAutomatico(): Promise<void> {
    await this.executar(() => this.backup.configurarAutomatico(!this.automatico()));
  }

  async alternarLembretes(): Promise<void> {
    await this.executar(() => this.backup.configurarLembretes(!this.lembretes()));
  }

  abrirRedefinicao(): void {
    if (this.ocupado() || !this.senhaConfigurada()) return;
    this.confirmarRedefinicao.set(false);
    this.erro.set('');
    this.redefinicaoAberta.set(true);
  }

  fecharRedefinicao(): void {
    if (this.ocupado()) return;
    this.confirmarRedefinicao.set(false);
    this.redefinicaoAberta.set(false);
  }

  async redefinir(): Promise<void> {
    if (!this.redefinicaoAberta() || !this.confirmarRedefinicao()) return;
    await this.executar(async () => {
      await this.backup.redefinirProtecao();
      this.confirmarRedefinicao.set(false);
      this.redefinicaoAberta.set(false);
      this.permissao.set('prompt');
      this.mensagem.set('Proteção redefinida. Os backups anteriores não foram alterados.');
    });
  }

  rotuloOrigem(origem: EventoBackup['origem']): string {
    const rotulos: Record<EventoBackup['origem'], string> = {
      manual: 'Manual',
      automatico: 'Automático',
      download: 'Download',
    };
    return rotulos[origem];
  }

  rotuloEstado(estado: EventoBackup['estado']): string {
    const rotulos: Record<EventoBackup['estado'], string> = {
      gravado: 'Gravado e conferido',
      download_solicitado: 'Download solicitado',
      sem_permissao: 'Sem permissão',
      sem_destino: 'Sem destino',
      falha: 'Falha na gravação',
    };
    return rotulos[estado];
  }

  private async atualizarPermissao(): Promise<void> {
    const destino = this.destino();
    this.permissao.set(destino ? await destino.queryPermission({ mode: 'readwrite' }) : 'prompt');
  }

  private async executar(operacao: () => Promise<void>): Promise<void> {
    if (this.ocupado()) return;
    this.operando.set(true);
    this.mensagem.set('');
    this.erro.set('');
    try {
      await operacao();
    } catch (erro) {
      this.erro.set(erro instanceof Error ? erro.message : 'Não foi possível concluir a operação.');
    } finally {
      this.operando.set(false);
    }
  }
}
