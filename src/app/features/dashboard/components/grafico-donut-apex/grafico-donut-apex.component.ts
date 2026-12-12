import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import { ChangeDetectionStrategy, Component, Input, OnChanges, inject } from '@angular/core';
import {
  CORES_APEX,
  rotuloSeguroGrafico,
  TOOLTIP_APEX,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { AnaliseFinanceiraService } from '../../../../core/services/analise-financeira.service';
import { Transacao } from '../../../../shared/models/transacao.model';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

@Component({
  selector: 'app-grafico-donut-apex',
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
export class GraficoDonutApexComponent implements OnChanges {
  private readonly analytics = inject(AnaliseFinanceiraService);
  @Input() transacoes: Transacao[] = [];
  @Input() topN = 8;
  @Input() titulo = 'Distribuição das despesas';
  opcoes: OpcoesGrafico = {};

  ngOnChanges(): void {
    const dados = this.analytics.gastosPorCategoria(this.transacoes, this.topN);
    this.opcoes = {
      chart: { type: 'donut', height: 260, toolbar: { show: false }, redrawOnParentResize: true },
      series: dados.map((item) => item.valor),
      labels: dados.map((item) => rotuloSeguroGrafico(item.label)),
      dataLabels: { enabled: false },
      stroke: { width: 2, colors: ['#191e24'] },
      plotOptions: { pie: { donut: { size: '72%' } } },
      theme: { mode: 'dark' },
      legend: { position: 'bottom' },
      tooltip: TOOLTIP_APEX,
      colors: CORES_APEX,
      responsive: [
        { breakpoint: 640, options: { chart: { height: 220 }, legend: { position: 'bottom' } } },
      ],
    };
  }
}
