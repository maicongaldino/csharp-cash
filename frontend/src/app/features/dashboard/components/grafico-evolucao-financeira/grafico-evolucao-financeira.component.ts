import { ValorPrivadoComponent } from '../../../../shared/components/valor-privado/valor-privado.component';
import {
  ChangeDetectionStrategy,
  Component,
  NgZone,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import type { evolucaoMensal } from '../../../../shared/utils/inteligencia-financeira.util';
import { somarValores } from '../../../../shared/utils/monetario.util';
import {
  CORES_APEX,
  GRID_APEX,
  TOOLTIP_APEX,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';
import { SeletorOpcoesComponent } from '../../../../design-system/components/seletor-opcoes/seletor-opcoes.component';

const moedaEixo = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

@Component({
  selector: 'app-grafico-evolucao-financeira',
  imports: [
    ValorPrivadoComponent,
    CurrencyPipe,
    PainelGraficoComponent,
    GraficoApexComponent,
    SeletorOpcoesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-painel-grafico
      class="flex h-full flex-col gap-3"
      titulo="Evolução financeira"
      descricao="Receitas e despesas registradas nos últimos seis meses. Lacunas indicam ausência de registros."
    >
      <div class="cash-evolucao-composicao">
        <div class="min-w-0">
          @if (!mesesRegistrados()) {
            <p class="text-sm text-(--texto-secundario)">
              Nenhum registro nos seis meses selecionados.
            </p>
          }
          <app-grafico-apex
            [opcoes]="opcoes()"
            [somenteDados]="mesesRegistrados() === 0"
            titulo="Evolução financeira"
          />
        </div>
        <div class="cash-evolucao-resumo">
          <div>
            <p class="text-sm text-(--texto-secundario)">Média mensal de despesas</p>
            <strong class="cash-analise-valor text-(--foco)">
              <app-valor-privado
                [texto]="
                  mediaDespesas() === null ? 'Sem registros' : (mediaDespesas() | currency: 'BRL')
                "
              />
            </strong>
            <p class="text-xs text-(--texto-secundario)">
              {{ mesesRegistrados() }} de 6 meses com registros
            </p>
          </div>
          <div>
            <p class="text-sm text-(--texto-secundario)">Resultado do último mês exibido</p>
            <strong
              class="cash-analise-valor"
              [style.color]="
                saldoFinal() === null
                  ? 'var(--texto)'
                  : (saldoFinal() ?? 0) < 0
                    ? 'var(--cor-erro)'
                    : 'var(--cor-sucesso)'
              "
            >
              <app-valor-privado
                [texto]="saldoFinal() === null ? 'Sem registros' : (saldoFinal() | currency: 'BRL')"
              />
            </strong>
            <p class="text-sm text-(--texto-secundario)">
              Receitas menos despesas registradas. Não representa saldo bancário.
            </p>
          </div>
        </div>
      </div>
      <div class="cash-evolucao-rodape">
        <label for="evolucao-mes">Consultar mês</label>
        <app-seletor-opcoes
          [id]="'evolucao-mes'"
          rotulo="Consultar mês"
          [valor]="dados().at(-1)?.competencia ?? ''"
          [opcoes]="opcoesMes()"
          (alterado)="selecionarMes.emit($event)"
        />
        <ng-content />
      </div>
    </app-painel-grafico>
  `,
})
export class GraficoEvolucaoFinanceiraComponent {
  private readonly zona = inject(NgZone);
  readonly dados = input.required<ReturnType<typeof evolucaoMensal>>();
  readonly selecionarMes = output<string>();
  readonly opcoesMes = computed(() =>
    this.dados().map((mes) => ({
      valor: mes.competencia,
      rotulo: mes.competencia.slice(5) + '/' + mes.competencia.slice(0, 4),
    })),
  );
  readonly mesesRegistrados = computed(
    () => this.dados().filter((mes) => mes.despesas !== null).length,
  );
  readonly mediaDespesas = computed(() => {
    const meses = this.dados().filter((mes) => mes.despesas !== null);
    return meses.length ? somarValores(meses.map((mes) => mes.despesas ?? 0)) / meses.length : null;
  });
  readonly saldoFinal = computed(() => {
    const ultimo = this.dados().at(-1);
    if (!ultimo || ultimo.receitas === null || ultimo.despesas === null) return null;
    return somarValores([ultimo.receitas, -ultimo.despesas]);
  });
  readonly opcoes = computed<OpcoesGrafico>(() => ({
    chart: {
      type: 'line',
      height: 300,
      toolbar: { show: false },
      events: {
        dataPointSelection: (_evento, _grafico, selecao) => {
          const mes = this.dados()[selecao.dataPointIndex];
          if (mes) this.zona.run(() => this.selecionarMes.emit(mes.competencia));
        },
      },
    },
    series: [
      { name: 'Receitas', type: 'line', data: this.dados().map((mes) => mes.receitas) },
      { name: 'Despesas', type: 'area', data: this.dados().map((mes) => mes.despesas) },
    ],
    xaxis: {
      categories: this.dados().map(
        (mes) => mes.competencia.slice(5) + '/' + mes.competencia.slice(0, 4),
      ),
      labels: {
        formatter: (valor) =>
          ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][
            Number(String(valor).slice(0, 2)) - 1
          ] ?? valor,
      },
    },
    yaxis: { min: 0, labels: { formatter: (valor) => moedaEixo.format(valor) } },
    stroke: { curve: 'straight', width: 2.5 },
    fill: { type: 'solid', opacity: [1, 0.08] },
    markers: { size: 5, strokeWidth: 2, hover: { sizeOffset: 2 } },
    colors: [CORES_APEX[4], CORES_APEX[0]],
    tooltip: { ...TOOLTIP_APEX, shared: false, intersect: true },
    grid: GRID_APEX,
    dataLabels: { enabled: false },
    legend: { position: 'bottom' },
    responsive: [{ breakpoint: 640, options: { chart: { height: 220 } } }],
  }));
}
