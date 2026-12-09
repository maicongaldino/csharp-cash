import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  signal,
} from '@angular/core';
import {
  MAXIMO_SENHA_BACKUP,
  MINIMO_NOVA_SENHA_BACKUP,
  requisitosSenhaBackup,
} from '../../../core/backup/politica-senha-backup';

@Component({
  selector: 'app-senha-backup',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  templateUrl: './senha-backup.component.html',
})
export class SenhaBackupComponent {
  readonly idSenha = input.required<string>();
  readonly idConfirmacao = input.required<string>();
  readonly existente = input(false);
  readonly desabilitado = input(false);
  readonly senha = model.required<string>();
  readonly confirmacao = model.required<string>();
  protected readonly visivel = signal(false);
  protected readonly minimo = MINIMO_NOVA_SENHA_BACKUP;
  protected readonly maximo = MAXIMO_SENHA_BACKUP;
  protected readonly requisitos = computed(() => requisitosSenhaBackup(this.senha()));
  protected readonly atendidos = computed(
    () => this.requisitos().filter((item) => item.atendido).length,
  );
  protected readonly coincidem = computed(
    () => !!this.confirmacao() && this.senha() === this.confirmacao(),
  );

  constructor() {
    effect(() => {
      if (!this.senha() && !this.confirmacao()) this.visivel.set(false);
    });
  }
}
