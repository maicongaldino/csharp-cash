import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { formatarCompetencia } from '../../../../shared/utils/data.util';
import type { evolucaoMensal } from '../../../../shared/utils/inteligencia-financeira.util';
import { CORES_APEX, GRID_APEX, TOOLTIP_APEX, type OpcoesGrafico } from '../../../../core/utils/graficos.util';
import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

@Component({
  selector: 'app-grafico-evolucao-financeira',
  imports: [PainelGraficoComponent, GraficoApexComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-painel-grafico
      class="flex h-full flex-col gap-3"
      titulo="Evolução financeira"
      descricao="Receitas e despesas registradas nos últimos seis meses. Lacunas indicam ausência de registros."
    >
      <app-grafico-apex [opcoes]="opcoes()" titulo="Evolução financeira" />
      <div class="flex flex-wrap gap-2" aria-label="Consultar movimentações de um mês">
        @for (mes of dados(); track mes.competencia) {
          <button
            type="button"
            class="cash-acao-secundaria min-h-11 text-xs"
            [attr.aria-label]="'Consultar ' + formatarCompetencia(mes.competencia)"
            (click)="selecionarMes.emit(mes.competencia)"
          >
            {{ mes.competencia.slice(5) }}/{{ mes.competencia.slice(0, 4) }}
          </button>
        }
      </div>
    </app-painel-grafico>
  `,
})
export class GraficoEvolucaoFinanceiraComponent {
  readonly dados = input.required<ReturnType<typeof evolucaoMensal>>();
  readonly selecionarMes = output<string>();
  readonly formatarCompetencia = formatarCompetencia;
  readonly opcoes = computed<OpcoesGrafico>(() => ({
    chart: { type: 'line', height: 250, toolbar: { show: false } },
    series: [
      { name: 'Receitas', data: this.dados().map((mes) => mes.receitas) },
      { name: 'Despesas', data: this.dados().map((mes) => mes.despesas) },
    ],
    xaxis: { categories: this.dados().map((mes) => mes.competencia.slice(5) + '/' + mes.competencia.slice(0, 4)) },
    stroke: { curve: 'straight', width: 2.5 },
    markers: { size: 4 },
    colors: [CORES_APEX[4], CORES_APEX[0]],
    tooltip: TOOLTIP_APEX,
    grid: GRID_APEX,
    dataLabels: { enabled: false },
    legend: { position: 'bottom' },
  }));
}
