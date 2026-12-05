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
import { intervaloValido, type EventoBackup } from '../../../../core/backup/agendamento-backup';
import type { DestinoAutorizado } from '../../../../core/backup/destino-de-backup';
import { BotaoComponent } from '../../../../design-system/components/botao/botao.component';

import { SeletorOpcoesComponent } from '../../../../design-system/components/seletor-opcoes/seletor-opcoes.component';

@Component({
  selector: 'app-destino-backup',
  imports: [BotaoComponent, DatePipe, SeletorOpcoesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './destino-backup.component.html',
})
export class DestinoBackupComponent {
  private readonly backup = inject(BackupService);
  readonly disponivel = this.backup.destinoDisponivel;
  readonly destino = signal<DestinoAutorizado | null>(null);
  readonly permissao = signal<PermissionState>('prompt');
  private readonly operando = signal(false);
  readonly ocupado = computed(() => this.operando() || this.backup.ocupado());
  readonly agendamento = this.backup.agendamento;
  readonly historico = this.backup.historico;
  readonly aviso = this.backup.aviso;
  readonly mensagem = signal('');
  readonly erro = signal('');
  readonly autorizado = computed(() => this.permissao() === 'granted');
  readonly frequenciaSelecionada = computed(() => String(this.agendamento().intervaloDias));
  readonly frequencias = computed(() => [
    { valor: '0', rotulo: 'Desativado' },
    ...[1, 7, 30].map((dias) => ({
      valor: String(dias),
      rotulo: dias === 1 ? 'A cada 1 dia' : `A cada ${dias} dias`,
      desabilitada: !this.autorizado(),
    })),
  ]);

  constructor() {
    if (this.disponivel) void this.carregarDestino();
    effect(() => {
      const operacao = this.historico()[0];
      if (this.aviso() && operacao?.estado === 'sem_permissao') this.permissao.set('prompt');
    });
  }

  async selecionar(): Promise<void> {
    await this.executar(async () => {
      const resultado = await this.backup.selecionarDestino();
      if (resultado.estado === 'cancelado') {
        this.mensagem.set('Seleção cancelada. O destino anterior foi mantido.');
        return;
      }

      if (resultado.estado === 'indisponivel') {
        this.erro.set('Este navegador não permite vincular arquivos. Use o download manual.');
        return;
      }

      if (resultado.estado === 'selecionado') {
        this.destino.set(resultado.destino);
        await this.atualizarPermissao();
        this.mensagem.set('Arquivo vinculado. Nenhum backup foi gravado ainda.');
      }
    });
  }

  async autorizar(): Promise<void> {
    const destino = this.destino();
    if (!destino) return;

    await this.executar(async () => {
      this.permissao.set(await this.backup.solicitarPermissao(destino));
      this.mensagem.set(
        this.autorizado()
          ? 'Permissão concedida.'
          : 'Permissão não concedida. Nenhum arquivo alterado.',
      );
    });
  }

  async gravar(): Promise<void> {
    const destino = this.destino();
    if (!destino) return;

    await this.executar(async () => {
      const resultado = await this.backup.gravarNoDestino();
      if (resultado.estado === 'gravado') {
        this.mensagem.set(`Backup gravado e conferido: ${resultado.nome}.`);
        return;
      }

      this.permissao.set('prompt');
      this.erro.set(
        resultado.estado === 'sem_permissao'
          ? 'Autorize novamente o acesso ao arquivo antes de gravar.'
          : 'Selecione um arquivo de destino.',
      );
    });
  }

  async desvincular(): Promise<void> {
    await this.executar(async () => {
      await this.backup.desvincularDestino();
      this.destino.set(null);
      this.permissao.set('prompt');
      this.mensagem.set('Destino desvinculado. O arquivo foi mantido.');
    });
  }

  async configurarFrequencia(valor: string): Promise<void> {
    const intervalo = Number(valor);
    if (!intervaloValido(intervalo) || (intervalo !== 0 && !this.autorizado())) return;

    await this.executar(async () => {
      if (intervalo !== 0) {
        await this.atualizarPermissao();
        if (!this.autorizado()) {
          this.erro.set('Autorize o arquivo para ativar o backup automático.');
          return;
        }
      }
      await this.backup.configurarAgendamento(intervalo);
      this.mensagem.set(
        intervalo === 0 ? 'Backup automático desativado.' : 'Backup automático ativado.',
      );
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

  private async carregarDestino(): Promise<void> {
    await this.executar(async () => {
      await this.backup.inicializar();
      this.destino.set(await this.backup.obterDestino());
      await this.atualizarPermissao();
    });
  }

  private async atualizarPermissao(): Promise<void> {
    this.permissao.set('prompt');
    const destino = this.destino();
    if (destino) this.permissao.set(await destino.queryPermission({ mode: 'readwrite' }));
  }

  /** Impede operações simultâneas e mantém mensagens de resultado acessíveis. */
  private async executar(operacao: () => Promise<void>): Promise<void> {
    if (this.ocupado()) return;
    this.operando.set(true);
    this.mensagem.set('');
    this.erro.set('');

    try {
      await operacao();
    } catch {
      this.erro.set('Não foi possível concluir a operação. Verifique o arquivo e tente novamente.');
    } finally {
      this.operando.set(false);
    }
  }
}
