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
  standalone: true,
  imports: [GraficoApexComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="bg-slate-900/80 border border-white/5 p-6 rounded-3xl min-h-[320px] sm:min-h-[360px]"
    >
      <h3 class="text-lg font-bold mb-1 text-white">{{ titulo }}</h3>
      <p class="text-[11px] text-slate-500 mb-3">Linha pontilhada indica renda mensal</p>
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
