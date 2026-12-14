import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import { ChangeDetectionStrategy, Component, Input, OnChanges, inject } from '@angular/core';
import {
  CORES_APEX,
  GRID_APEX,
  TEMA_APEX,
  TOOLTIP_APEX,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { AnaliseFinanceiraService } from '../../../../core/services/analise-financeira.service';
import { Transacao } from '../../../../shared/models/transacao.model';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

@Component({
  selector: 'app-grafico-fluxo-diario-apex',
  imports: [GraficoApexComponent, PainelGraficoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-painel-grafico
      class="flex flex-col gap-3"
      [titulo]="titulo"
    >
      <app-grafico-apex
        [opcoes]="opcoes"
        [titulo]="titulo"
      />
    </app-painel-grafico>
  `,
})
export class GraficoFluxoDiarioApexComponent implements OnChanges {
  private readonly analytics = inject(AnaliseFinanceiraService);
  @Input() transacoes: Transacao[] = [];
  @Input() filtroTodoPeriodo = false;
  @Input() anoMes = '';
  titulo = 'Despesas por dia';
  opcoes: OpcoesGrafico = {};

  ngOnChanges(): void {
    const dados = this.analytics.montarGraficoBarras(
      this.transacoes,
      this.filtroTodoPeriodo,
      this.anoMes,
    );
    if (this.filtroTodoPeriodo) {
      this.titulo = 'Despesas por mês';
    } else {
      const [ano, mes] = this.anoMes.split('-');
      const data = new Date(Number(ano), Number(mes) - 1, 1);
      const formatado = data.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      this.titulo = `Despesas por dia (${formatado})`;
    }
    this.opcoes = {
      chart: { type: 'bar', height: 300, toolbar: { show: false }, redrawOnParentResize: true },
      series: [{ name: 'Despesas', data: dados.map((item) => item.valor) }],
      xaxis: {
        categories: dados.map((item) => item.label),
        tickAmount: 6,
        labels: { rotate: -45 },
      },
      yaxis: {
        min: 0,
        labels: {
          formatter: (valor) =>
            new Intl.NumberFormat('pt-BR', {
              style: 'currency',
              currency: 'BRL',
              notation: 'compact',
              maximumFractionDigits: 1,
            }).format(valor),
        },
      },
      plotOptions: { bar: { borderRadius: 6, columnWidth: '55%' } },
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
