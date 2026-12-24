import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';

@Component({
  selector: 'app-cta-cadastro-publico',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cta-cadastro-publico.component.html',
  styleUrl: './cta-cadastro-publico.component.css',
})
export class CtaCadastroPublicoComponent {
  readonly tituloCurto = input<string>();
  readonly titulo = input('Transforme essa simulação em controle real');
  readonly subtitulo = input(
    'Crie sua conta gratuita no C#ASH para acompanhar gastos, cartões, fixos e metas em um só lugar.',
  );
  readonly textoBotao = input('Criar conta gratuita');
  readonly queryParams = input<Params | null>(null);
}
