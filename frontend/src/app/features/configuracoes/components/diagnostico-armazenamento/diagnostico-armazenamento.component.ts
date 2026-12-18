import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { BotaoComponent } from '../../../../design-system/components/botao/botao.component';

@Component({
  selector: 'app-diagnostico-armazenamento',
  imports: [BotaoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './diagnostico-armazenamento.component.html',
})
export class DiagnosticoArmazenamentoComponent {
  readonly disponivel = typeof navigator.storage?.persist === 'function';
  readonly persistente = signal<boolean | null>(null);
  readonly estimativa = signal<StorageEstimate | null>(null);
  readonly ocupado = signal(false);
  readonly mensagem = signal('');
  readonly situacao = computed(() =>
    this.persistente() === null
      ? 'Não confirmada'
      : this.persistente()
        ? 'Autorizado pelo navegador'
        : 'Não autorizado',
  );
  readonly uso = computed(() => this.formatar(this.estimativa()?.usage));
  readonly limite = computed(() => this.formatar(this.estimativa()?.quota));
  readonly riscoEspaco = computed(() => {
    const dados = this.estimativa();
    return !!dados?.quota && (dados.usage ?? 0) / dados.quota >= 0.9;
  });

  constructor() {
    void this.consultar();
  }

  async consultar(): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    try {
      await this.atualizar();
    } finally {
      this.ocupado.set(false);
    }
  }

  async solicitar(): Promise<void> {
    if (!this.disponivel || this.ocupado()) return;
    this.ocupado.set(true);
    try {
      const concedida = await navigator.storage.persist();
      this.mensagem.set(
        concedida
          ? 'Persistência concedida. Mantenha também uma cópia externa.'
          : 'O navegador não concedeu persistência. O uso continua disponível.',
      );
      await this.atualizar();
    } catch {
      this.mensagem.set('Não foi possível solicitar persistência. O uso continua disponível.');
    } finally {
      this.ocupado.set(false);
    }
  }

  private async atualizar(): Promise<void> {
    const [persistencia, estimativa] = await Promise.allSettled([
      navigator.storage?.persisted?.(),
      navigator.storage?.estimate?.(),
    ]);
    this.persistente.set(
      persistencia.status === 'fulfilled' && typeof persistencia.value === 'boolean'
        ? persistencia.value
        : null,
    );
    this.estimativa.set(estimativa.status === 'fulfilled' ? (estimativa.value ?? null) : null);
  }

  private formatar(bytes: number | undefined): string {
    if (bytes === undefined || !Number.isFinite(bytes)) return 'Indisponível';
    return (
      new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024) +
      ' MiB'
    );
  }
}
