import { ChangeDetectionStrategy, Component, Input, OnChanges, inject } from '@angular/core';
import {
  CORES_APEX,
  GRID_APEX,
  TEMA_APEX,
  TOOLTIP_APEX,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { ServicoDeAnalytics } from '../../../../core/services/servico-de-analytics.service';
import { Transacao } from '../../../../shared/models/transacao.model';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

@Component({
  selector: 'app-grafico-saldo-acumulado-apex',
  imports: [GraficoApexComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="cash-panel h-full min-h-[320px] min-w-0"
    >
      <h3 class="text-lg font-bold mb-1 text-white">{{ titulo }}</h3>
      @if (valorReferencia) {
        <p class="mb-3 text-xs text-slate-400">Linha pontilhada indica renda mensal</p>
      }
      <app-grafico-apex [opcoes]="opcoes" [titulo]="titulo" />
    </div>
  `,
})
export class GraficoSaldoAcumuladoApexComponent implements OnChanges {
  private readonly analytics = inject(ServicoDeAnalytics);
  @Input() transacoes: Transacao[] = [];
  @Input() valorReferencia?: number;
  @Input() titulo = 'Saldo Acumulado no Mês';
  opcoes: OpcoesGrafico = {};

  ngOnChanges(): void {
    const dados = this.analytics.saldoAcumuladoMensal(this.transacoes);
    const renda = this.valorReferencia ?? 0;
    this.opcoes = {
      chart: { type: 'line', height: 250, toolbar: { show: false }, redrawOnParentResize: true },
      series: [{ name: 'Saldo', data: dados.map((item) => item.valor) }],
      xaxis: {
        categories: dados.map((item) => item.label),
        tickAmount: 6,
        labels: { rotate: -45 },
      },
      yaxis: { labels: { formatter: (valor) => Math.round(valor).toString() } },
      stroke: { curve: 'smooth', width: 3 },
      tooltip: TOOLTIP_APEX,
      grid: GRID_APEX,
      theme: TEMA_APEX,
      colors: [CORES_APEX[1]],
      annotations: {
        yaxis: renda
          ? [{ y: renda, borderColor: '#64748b', strokeDashArray: 4, label: { text: 'Renda' } }]
          : [],
      },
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
