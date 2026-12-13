import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { PainelGraficoComponent } from '../../../design-system/components/painel-grafico/painel-grafico.component';
import type { intensidadeHistorica } from '../../utils/inteligencia-financeira.util';

@Component({
  selector: 'app-mapa-despesas',
  imports: [CurrencyPipe, DatePipe, PainelGraficoComponent],
  templateUrl: './mapa-despesas.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
})
export class MapaDespesasComponent {
  readonly mapasExibidos = input.required<ReturnType<typeof intensidadeHistorica>>();
  readonly visaoMapa = input.required<'mensal' | 'historico'>();
  readonly dataSelecionada = input<string | null>(null);
  readonly alterarVisao = output<'mensal' | 'historico'>();
  readonly selecionarDia = output<string>();
  readonly consultarDia = output<string>();
  readonly diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  private readonly dias = computed(() => this.mapasExibidos().flatMap((mes) => mes.dias));
  readonly diaMapaSelecionado = computed(() =>
    this.dias().find((dia) => dia.data === this.dataSelecionada()),
  );
  readonly diasMaioresGastos = computed(() =>
    this.dias()
      .filter((dia) => dia.total !== null)
      .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || a.data.localeCompare(b.data))
      .slice(0, 3),
  );
}
