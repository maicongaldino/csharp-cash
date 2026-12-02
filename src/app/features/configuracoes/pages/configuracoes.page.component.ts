import { Component, OnDestroy, inject, signal } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { BackupService } from '../../../core/services/backup.service';
import { DestinoBackupComponent } from '../components/destino-backup/destino-backup.component';

interface BackupPreparado {
  nome: string;
  url: SafeUrl;
}

@Component({
  selector: 'app-configuracoes-page',
  standalone: true,
  imports: [BotaoComponent, DestinoBackupComponent],
  templateUrl: './configuracoes.page.component.html',
})
export class ConfiguracoesPageComponent implements OnDestroy {
  private readonly backup = inject(BackupService);
  private readonly sanitizer = inject(DomSanitizer);
  private urlBackup?: string;
  private destruido = false;
  readonly preparando = signal(false);
  readonly arquivo = signal<BackupPreparado | null>(null);
  readonly mensagem = signal('');
  readonly erro = signal('');

  async prepararBackup(): Promise<void> {
    if (this.preparando()) return;
    this.preparando.set(true);
    this.mensagem.set('');
    this.erro.set('');
    this.liberarArquivo();

    try {
      const resultado = await this.backup.preparar();
      if (this.destruido) return;

      this.urlBackup = URL.createObjectURL(resultado.blob);
      // A URL é criada exclusivamente a partir do snapshot local, nunca de entrada externa.
      this.arquivo.set({
        nome: resultado.nome,
        url: this.sanitizer.bypassSecurityTrustUrl(this.urlBackup),
      });
      this.mensagem.set('Backup pronto. Baixe a cópia gerada para guardá-la fora do navegador.');
    } catch {
      if (!this.destruido) this.erro.set('Não foi possível gerar o backup. Tente novamente.');
    } finally {
      this.preparando.set(false);
    }
  }

  informarDownloadSolicitado(): void {
    const arquivo = this.arquivo();
    if (!arquivo) return;
    this.mensagem.set(`Download solicitado: ${arquivo.nome}. Confira o arquivo nos downloads.`);
    void this.backup.registrarDownloadSolicitado(arquivo.nome);
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.liberarArquivo();
  }

  private liberarArquivo(): void {
    if (this.urlBackup) URL.revokeObjectURL(this.urlBackup);
    this.urlBackup = undefined;
    this.arquivo.set(null);
  }
}
