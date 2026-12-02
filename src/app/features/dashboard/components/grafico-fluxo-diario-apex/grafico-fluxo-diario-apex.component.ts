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
  selector: 'app-grafico-fluxo-diario-apex',
  standalone: true,
  imports: [GraficoApexComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="bg-slate-900/80 border border-white/5 p-6 rounded-3xl min-h-[320px] sm:min-h-[360px]"
    >
      <h3 class="text-lg font-bold mb-6 flex items-center gap-2">
        <span class="w-2 h-6 bg-pink-500 rounded-full"></span>
        {{ titulo }}
      </h3>
      <app-grafico-apex [opcoes]="opcoes" [titulo]="titulo" />
    </div>
  `,
})
export class GraficoFluxoDiarioApexComponent implements OnChanges {
  private readonly analytics = inject(ServicoDeAnalytics);
  @Input() transacoes: Transacao[] = [];
  @Input() filtroTodoPeriodo = false;
  @Input() anoMes = '';
  titulo = 'Fluxo Diário';
  opcoes: OpcoesGrafico = {};

  ngOnChanges(): void {
    const dados = this.analytics.montarGraficoBarras(
      this.transacoes,
      this.filtroTodoPeriodo,
      this.anoMes,
    );
    if (this.filtroTodoPeriodo) {
      this.titulo = 'Evolução Mensal (Total Gasto)';
    } else {
      const [ano, mes] = this.anoMes.split('-');
      const data = new Date(Number(ano), Number(mes) - 1, 1);
      const formatado = data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      this.titulo = `Fluxo Diário (${formatado})`;
    }
    this.opcoes = {
      chart: { type: 'bar', height: 250, toolbar: { show: false }, redrawOnParentResize: true },
      series: [{ name: 'Despesas', data: dados.map((item) => item.valor) }],
      xaxis: {
        categories: dados.map((item) => item.label),
        tickAmount: 6,
        labels: { rotate: -45 },
      },
      yaxis: { labels: { formatter: (valor) => Math.round(valor).toString() } },
      plotOptions: { bar: { borderRadius: 6, columnWidth: '70%' } },
      dataLabels: { enabled: false },
      tooltip: TOOLTIP_APEX,
      grid: GRID_APEX,
      theme: TEMA_APEX,
      colors: [CORES_APEX[0]],
      responsive: [
        {
          breakpoint: 640,
          options: {
            chart: { height: 210 },
            xaxis: { tickAmount: 4 },
            plotOptions: { bar: { columnWidth: '60%' } },
            grid: { strokeDashArray: 4 },
          },
        },
      ],
    };
  }
}
