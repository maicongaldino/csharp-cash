import {
  ChangeDetectionStrategy,
  Component,
  NgZone,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import type { evolucaoMensal } from '../../../../shared/utils/inteligencia-financeira.util';
import {
  CORES_APEX,
  GRID_APEX,
  TOOLTIP_APEX,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

const moedaEixo = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

@Component({
  selector: 'app-grafico-evolucao-financeira',
  imports: [PainelGraficoComponent, GraficoApexComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-painel-grafico
      class="flex h-full flex-col gap-3"
      titulo="Evolução financeira"
      descricao="Receitas e despesas registradas nos últimos seis meses, em reais. Lacunas indicam ausência de registros."
    >
      <app-grafico-apex
        [opcoes]="opcoes()"
        titulo="Evolução financeira"
      />
      <div
        class="flex flex-wrap gap-2"
        role="group"
        aria-label="Consultar movimentações de um mês"
      >
        @for (mes of dados(); track mes.competencia) {
          <button
            type="button"
            class="cash-acao-secundaria min-h-11 text-xs"
            (click)="selecionarMes.emit(mes.competencia)"
          >
            <span class="sr-only">Consultar </span>
            {{ mes.competencia.slice(5) }}/{{ mes.competencia.slice(0, 4) }}
          </button>
        }
      </div>
    </app-painel-grafico>
  `,
})
export class GraficoEvolucaoFinanceiraComponent {
  private readonly zona = inject(NgZone);
  readonly dados = input.required<ReturnType<typeof evolucaoMensal>>();
  readonly selecionarMes = output<string>();
  readonly opcoes = computed<OpcoesGrafico>(() => ({
    chart: {
      type: 'line',
      height: 250,
      toolbar: { show: false },
      events: {
        dataPointSelection: (_evento, _grafico, selecao) => {
          const mes = this.dados()[selecao.dataPointIndex];
          if (mes) this.zona.run(() => this.selecionarMes.emit(mes.competencia));
        },
      },
    },
    series: [
      { name: 'Receitas', data: this.dados().map((mes) => mes.receitas) },
      { name: 'Despesas', data: this.dados().map((mes) => mes.despesas) },
    ],
    xaxis: {
      categories: this.dados().map(
        (mes) => mes.competencia.slice(5) + '/' + mes.competencia.slice(0, 4),
      ),
    },
    yaxis: { labels: { formatter: (valor) => moedaEixo.format(valor) } },
    stroke: { curve: 'straight', width: 2.5 },
    markers: { size: 4, hover: { sizeOffset: 2 } },
    colors: [CORES_APEX[4], CORES_APEX[0]],
    tooltip: { ...TOOLTIP_APEX, shared: false, intersect: true },
    grid: GRID_APEX,
    dataLabels: { enabled: false },
    legend: { position: 'bottom' },
  }));
}
