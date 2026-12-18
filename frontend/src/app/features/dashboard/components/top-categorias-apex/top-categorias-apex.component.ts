import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import { ChangeDetectionStrategy, Component, Input, OnChanges, inject } from '@angular/core';
import {
  CORES_APEX,
  GRID_APEX,
  TEMA_APEX,
  TOOLTIP_APEX,
  rotuloSeguroGrafico,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { AnaliseFinanceiraService } from '../../../../core/services/analise-financeira.service';
import { Transacao } from '../../../../shared/models/transacao.model';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

@Component({
  selector: 'app-top-categorias-apex',
  imports: [GraficoApexComponent, PainelGraficoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-painel-grafico
      class="flex h-full min-h-[320px] flex-col gap-3"
      [titulo]="titulo"
    >
      <app-grafico-apex
        [opcoes]="opcoes"
        [titulo]="titulo"
      />
    </app-painel-grafico>
  `,
})
export class TopCategoriasApexComponent implements OnChanges {
  private readonly analytics = inject(AnaliseFinanceiraService);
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
      // Fundo opaco mantém o contraste inclusive quando o rótulo excede uma barra curta.
      dataLabels: {
        enabled: true,
        style: { colors: dados.map(() => '#202024') },
        background: {
          enabled: true,
          foreColor: '#ffffff',
          opacity: 1,
          borderWidth: 0,
          borderRadius: 3,
          padding: 3,
        },
      },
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
