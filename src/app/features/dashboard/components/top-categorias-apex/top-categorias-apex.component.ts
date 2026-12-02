import { ChangeDetectionStrategy, Component, Input, OnChanges, inject } from '@angular/core';
import {
  CORES_APEX,
  GRID_APEX,
  TEMA_APEX,
  TOOLTIP_APEX,
  rotuloSeguroGrafico,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { ServicoDeAnalytics } from '../../../../core/services/servico-de-analytics.service';
import { Transacao } from '../../../../shared/models/transacao.model';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

@Component({
  selector: 'app-top-categorias-apex',
  imports: [GraficoApexComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="cash-panel h-full min-h-[320px] min-w-0"
    >
      <h3 class="text-lg font-bold mb-4">{{ titulo }}</h3>
      <app-grafico-apex [opcoes]="opcoes" [titulo]="titulo" />
    </div>
  `,
})
export class TopCategoriasApexComponent implements OnChanges {
  private readonly analytics = inject(ServicoDeAnalytics);
  @Input() transacoes: Transacao[] = [];
  @Input() topN = 5;
  readonly titulo = 'Maiores despesas por categoria';
  opcoes: OpcoesGrafico = {};

  ngOnChanges(): void {
    const dados = this.analytics.gastosPorCategoria(this.transacoes, this.topN);
    this.opcoes = {
      chart: { type: 'bar', height: 260, toolbar: { show: false }, redrawOnParentResize: true },
      series: [{ name: 'Total', data: dados.map((item) => item.valor) }],
      xaxis: {
        categories: dados.map((item) => rotuloSeguroGrafico(item.label)),
        labels: { rotate: -30 },
      },
      plotOptions: { bar: { horizontal: true, borderRadius: 6, distributed: true } },
      colors: CORES_APEX,
      tooltip: TOOLTIP_APEX,
      theme: TEMA_APEX,
      grid: GRID_APEX,
      responsive: [
        {
          breakpoint: 640,
          options: {
            chart: { height: 210 },
            xaxis: { tickAmount: 4 },
            grid: { strokeDashArray: 4 },
          },
        },
      ],
    };
  }
}
