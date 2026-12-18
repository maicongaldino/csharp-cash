import {
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { SenhaBackupComponent } from '../senha-backup/senha-backup.component';
import {
  exigirNovaSenhaBackup,
  novaSenhaBackupValida,
} from '../../../core/backup/politica-senha-backup';
import { criptografarBackup, importarSenhaBackup } from '../../../core/backup/criptografia-backup';
import {
  listarCopiasSeguranca,
  obterCopiaSeguranca,
  type CopiaSeguranca,
} from '../../../core/backup/copias-seguranca';

@Component({
  selector: 'app-copias-seguranca',
  imports: [BotaoComponent, DatePipe, SenhaBackupComponent],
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
  readonly nomeSelecionado = signal<string | null>(null);
  readonly senha = signal('');
  readonly confirmacao = signal('');
  readonly senhaValida = computed(() => novaSenhaBackupValida(this.senha(), this.confirmacao()));
  readonly download = signal<{ nome: string; url: SafeUrl } | null>(null);

  async consultar(): Promise<void> {
    await this.executar(async () => {
      this.copias.set(await listarCopiasSeguranca());
      this.consultado.set(true);
    });
  }

  abrirExportacao(nome: string): void {
    if (this.ocupado() || !this.copias().some((copia) => copia.nome === nome)) return;
    this.senha.set('');
    this.confirmacao.set('');
    this.erro.set('');
    this.liberarUrl();
    this.nomeSelecionado.set(nome);
  }

  fecharExportacao(): void {
    if (this.ocupado()) return;
    this.senha.set('');
    this.confirmacao.set('');
    this.nomeSelecionado.set(null);
  }

  async preparar(nome: string): Promise<void> {
    if (this.nomeSelecionado() !== nome || !this.senhaValida()) return;
    await this.executar(async () => {
      this.liberarUrl();
      try {
        exigirNovaSenhaBackup(this.senha(), this.confirmacao());
        const chave = await importarSenhaBackup(this.senha());
        const arquivo = await obterCopiaSeguranca(nome);
        const snapshot = await arquivo.arrayBuffer();
        try {
          const cifrado = await criptografarBackup(snapshot, chave);
          if (this.destruido) return;
          this.url = URL.createObjectURL(new Blob([cifrado]));
          this.download.set({
            nome: nome.replace(/\.db$/, '.cashbackup'),
            url: this.sanitizer.bypassSecurityTrustUrl(this.url),
          });
        } finally {
          new Uint8Array(snapshot).fill(0);
        }
      } finally {
        this.senha.set('');
        this.confirmacao.set('');
      }
    });
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.senha.set('');
    this.confirmacao.set('');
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
    } catch (erro) {
      this.erro.set(
        erro instanceof Error ? erro.message : 'Não foi possível acessar as cópias de segurança.',
      );
    } finally {
      this.ocupado.set(false);
    }
  }
}
