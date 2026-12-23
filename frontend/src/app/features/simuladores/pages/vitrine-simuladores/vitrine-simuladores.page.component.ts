import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CtaCadastroPublicoComponent } from '../../components/cta-cadastro-publico/cta-cadastro-publico.component';

interface CartaoSimulador {
  readonly id: 'objetivo' | 'parcelamento' | 'orcamento';
  readonly rota: string;
  readonly selo: string;
  readonly titulo: string;
  readonly pergunta: string;
  readonly destaque: string;
  readonly cta: string;
}

@Component({
  selector: 'app-vitrine-simuladores-page',
  imports: [RouterLink, CtaCadastroPublicoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './vitrine-simuladores.page.component.html',
  styleUrl: './vitrine-simuladores.page.component.css',
})
export class VitrineSimuladoresPageComponent {
  readonly cartoes: readonly CartaoSimulador[] = [
    {
      id: 'objetivo',
      rota: '/simuladores/objetivo',
      selo: 'Prazo e evolução',
      titulo: 'Objetivo e Reserva',
      pergunta: 'Em quanto tempo alcanço minha meta?',
      destaque: 'Presets prontos, rendimento estimado e simulação de +R$ 200/mês.',
      cta: 'Simular meta',
    },
    {
      id: 'parcelamento',
      rota: '/simuladores/avista-ou-parcelado',
      selo: 'Pix ou cartão',
      titulo: 'À vista vs. Parcelado',
      pergunta: 'Compensa o desconto no Pix ou parcelar?',
      destaque: 'Veredito imediato, economia líquida e ponto de equilíbrio em %.',
      cta: 'Comparar compra',
    },
    {
      id: 'orcamento',
      rota: '/simuladores/orcamento',
      selo: 'Saúde mensal',
      titulo: 'Raio-X do Orçamento',
      pergunta: 'Quanto da minha renda já está comprometida?',
      destaque: 'Diagnóstico visual, orçamento livre semanal e projeção anual.',
      cta: 'Fazer raio-x',
    },
  ];
}
