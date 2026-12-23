import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

@Component({
  selector: 'app-campo-senha',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campo-senha.component.html',
  styleUrl: './campo-senha.component.css',
})
export class CampoSenhaComponent {
  readonly controle = input.required<FormControl<string>>();
  readonly idCampo = input.required<string>();
  readonly nova = input(false);
  readonly descricao = input.required<string>();
  readonly visivel = signal(false);
}
