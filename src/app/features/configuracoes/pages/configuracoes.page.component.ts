import { Component, inject, signal } from '@angular/core';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { BackupService } from '../../../core/services/backup.service';

@Component({
  selector: 'app-configuracoes-page',
  standalone: true,
  imports: [BotaoComponent],
  templateUrl: './configuracoes.page.component.html',
})
export class ConfiguracoesPageComponent {
  private readonly backup = inject(BackupService);
  readonly baixando = signal(false);
  readonly mensagem = signal('');
  readonly erro = signal('');

  async baixarBackup(): Promise<void> {
    if (this.baixando()) return;
    this.baixando.set(true);
    this.mensagem.set('');
    this.erro.set('');

    try {
      const resultado = await this.backup.baixar();
      this.mensagem.set(
        `Download solicitado: ${resultado.nome}. Confira o arquivo na pasta de downloads.`,
      );
    } catch {
      this.erro.set('Não foi possível gerar o backup. Tente novamente.');
    } finally {
      this.baixando.set(false);
    }
  }
}
