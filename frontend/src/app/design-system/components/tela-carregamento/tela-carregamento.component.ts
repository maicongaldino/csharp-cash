import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-tela-carregamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tela-carregamento.component.css',
  templateUrl: './tela-carregamento.component.html',
})
export class TelaCarregamentoComponent {
  readonly mensagem = input.required<string>();
  readonly erro = input(false);
  readonly tentarNovamente = output<void>();
}
