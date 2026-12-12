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
  selector: 'app-grafico-saldo-acumulado-apex',
  imports: [GraficoApexComponent, PainelGraficoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-painel-grafico
      class="flex h-full min-h-[320px] flex-col gap-3"
      [titulo]="titulo"
      [descricao]="descricaoReferencia"
    >
      <app-grafico-apex
        [opcoes]="opcoes"
        [titulo]="titulo"
      />
    </app-painel-grafico>
  `,
})
export class GraficoSaldoAcumuladoApexComponent implements OnChanges {
  private readonly analytics = inject(AnaliseFinanceiraService);
  @Input() transacoes: Transacao[] = [];
  @Input() valorReferencia?: number;
  @Input() titulo = 'Saldo Acumulado no Mês';
  opcoes: OpcoesGrafico = {};

  get descricaoReferencia(): string {
    if (!this.valorReferencia) return '';
    const valor = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
      this.valorReferencia,
    );
    return 'A linha pontilhada indica a renda mensal cadastrada: ' + valor + '.';
  }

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
      stroke: { curve: 'straight', width: 3 },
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
