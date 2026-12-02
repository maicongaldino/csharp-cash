import { Component, OnDestroy, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import {
  listarCopiasSeguranca,
  obterCopiaSeguranca,
  type CopiaSeguranca,
} from '../../../core/backup/copias-seguranca';

@Component({
  selector: 'app-copias-seguranca',
  imports: [BotaoComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './copias-seguranca.component.html',
})
export class CopiasSegurancaComponent implements OnDestroy {
  private readonly sanitizer = inject(DomSanitizer);
  private url?: string;
  private destruido = false;
  readonly copias = signal<CopiaSeguranca[]>([]);
  readonly consultado = signal(false);
  readonly ocupado = signal(false);
  readonly erro = signal('');
  readonly download = signal<{ nome: string; url: SafeUrl } | null>(null);

  async consultar(): Promise<void> {
    await this.executar(async () => {
      this.copias.set(await listarCopiasSeguranca());
      this.consultado.set(true);
    });
  }

  async preparar(nome: string): Promise<void> {
    await this.executar(async () => {
      this.liberarUrl();
      const arquivo = await obterCopiaSeguranca(nome);
      if (this.destruido) return;
      this.url = URL.createObjectURL(arquivo);
      this.download.set({
        nome,
        url: this.sanitizer.bypassSecurityTrustUrl(this.url),
      });
    });
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.liberarUrl();
  }

  private liberarUrl(): void {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = undefined;
    this.download.set(null);
  }

  private async executar(operacao: () => Promise<void>): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set('');
    try {
      await operacao();
    } catch {
      this.erro.set('Não foi possível acessar as cópias de segurança.');
    } finally {
      this.ocupado.set(false);
    }
  }
}
