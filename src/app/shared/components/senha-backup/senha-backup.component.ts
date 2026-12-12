import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import {
  MAXIMO_SENHA_BACKUP,
  MINIMO_NOVA_SENHA_BACKUP,
  novaSenhaBackupValida,
  requisitosSenhaBackup,
} from '../../../core/backup/politica-senha-backup';

@Component({
  selector: 'app-senha-backup',
  imports: [DialogoAdaptativoComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './senha-backup.component.html',
  styleUrl: './senha-backup.component.scss',
})
export class SenhaBackupComponent {
  readonly idSenha = input.required<string>();
  readonly idConfirmacao = input.required<string>();
  readonly titulo = input.required<string>();
  readonly acao = input.required<string>();
  readonly tituloResultado = input('Backup preparado');
  readonly existente = input(false);
  readonly desabilitado = input(false);
  readonly concluido = input(false);
  readonly erro = input('');
  readonly senha = model.required<string>();
  readonly confirmacao = model.required<string>();
  readonly confirmar = output<void>();
  readonly fechar = output<void>();
  protected readonly etapa = signal<1 | 2>(1);
  protected readonly visivel = signal(false);
  protected readonly ciente = signal(false);
  protected readonly minimo = MINIMO_NOVA_SENHA_BACKUP;
  protected readonly maximo = MAXIMO_SENHA_BACKUP;
  protected readonly requisitos = computed(() => requisitosSenhaBackup(this.senha()));
  protected readonly atendidos = computed(
    () => this.requisitos().filter((item) => item.atendido).length,
  );
  protected readonly coincidem = computed(
    () => !!this.confirmacao() && this.senha() === this.confirmacao(),
  );
  protected readonly podeAvancar = computed(() =>
    this.existente()
      ? this.senha().length >= 12 && this.senha().length <= this.maximo
      : this.etapa() === 1
        ? this.requisitos().every((item) => item.atendido)
        : this.ciente() && novaSenhaBackupValida(this.senha(), this.confirmacao()),
  );
  private readonly injector = inject(Injector);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campoEtapa');
  private readonly resultado = viewChild<ElementRef<HTMLElement>>('resultado');

  constructor() {
    effect(() => {
      if (!this.senha() && !this.confirmacao()) {
        this.visivel.set(false);
        this.ciente.set(false);
        this.etapa.set(1);
      }
      if (this.concluido()) {
        afterNextRender(() => this.resultado()?.nativeElement.focus(), {
          injector: this.injector,
        });
      }
    });
  }

  avancar(): void {
    if (this.desabilitado() || !this.podeAvancar() || this.concluido()) return;
    if (!this.existente() && this.etapa() === 1) {
      this.etapa.set(2);
      this.visivel.set(false);
      this.focarCampo();
      return;
    }
    this.confirmar.emit();
  }

  voltar(): void {
    if (this.desabilitado()) return;
    this.etapa.set(1);
    this.visivel.set(false);
    this.ciente.set(false);
    this.focarCampo();
  }

  cancelar(): void {
    if (this.desabilitado()) return;
    this.senha.set('');
    this.confirmacao.set('');
    this.fechar.emit();
  }

  private focarCampo(): void {
    afterNextRender(() => this.campo()?.nativeElement.focus(), { injector: this.injector });
  }
}
