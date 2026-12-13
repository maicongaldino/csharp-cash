import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  Input,
  NgZone,
  OnChanges,
  inject,
  output,
} from '@angular/core';
import {
  CORES_APEX,
  CORES_APEX_CLARO,
  rotuloSeguroGrafico,
  TOOLTIP_APEX,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { distribuicaoDespesas } from '../../../../shared/utils/inteligencia-financeira.util';
import { TemaService } from '../../../../core/services/tema.service';
import { somarValores } from '../../../../shared/utils/monetario.util';
import { Transacao } from '../../../../shared/models/transacao.model';
import { GraficoApexComponent } from '../grafico-apex/grafico-apex.component';

@Component({
  selector: 'app-grafico-donut-apex',
  imports: [GraficoApexComponent, PainelGraficoComponent, CurrencyPipe, DecimalPipe],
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
      <p class="text-xs text-(--texto-secundario)">
        Percentual de todas as despesas do período e dos demais filtros.
      </p>
      @for (item of dados; track item.categoria; let i = $index) {
        @if (item.categoria !== null) {
          <button
            type="button"
            class="cash-grupo-grafico min-h-11 w-full text-left"
            [attr.aria-pressed]="categoriaSelecionada === item.categoria"
            (click)="selecionarCategoria.emit(item.categoria)"
          >
            <span class="flex min-w-0 items-center gap-2 wrap-break-word">
              <span
                class="h-2.5 w-2.5 shrink-0 rounded-full"
                [style.background]="cores()[i % cores().length]"
                aria-hidden="true"
              ></span>
              {{ item.categoria }}
            </span>
            <span class="text-right tabular-nums"
              >{{ item.valor | currency: 'BRL' }} · {{ item.percentual | number: '1.0-1' }}%</span
            >
          </button>
        } @else {
          <p class="flex items-center gap-2 text-sm text-(--texto-secundario)">
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full"
              [style.background]="cores()[i % cores().length]"
              aria-hidden="true"
            ></span>
            Demais categorias: {{ item.valor | currency: 'BRL' }} ·
            {{ item.percentual | number: '1.0-1' }}%
          </p>
        }
      }
    </app-painel-grafico>
  `,
})
export class GraficoDonutApexComponent implements OnChanges {
  private readonly zona = inject(NgZone);
  private readonly tema = inject(TemaService);
  readonly cores = computed(() => (this.tema.tema() === 'claro' ? CORES_APEX_CLARO : CORES_APEX));
  @Input() transacoes: Transacao[] = [];
  @Input() topN = 8;
  @Input() titulo = 'Distribuição das despesas';
  @Input() categoriaSelecionada = '';
  readonly selecionarCategoria = output<string>();
  dados: ReturnType<typeof distribuicaoDespesas> = [];
  opcoes: OpcoesGrafico = {};

  ngOnChanges(): void {
    this.dados = distribuicaoDespesas(this.transacoes, this.topN);
    this.opcoes = {
      chart: {
        type: 'donut',
        height: 260,
        toolbar: { show: false },
        redrawOnParentResize: true,
        events: {
          dataPointSelection: (_evento, _grafico, selecao) => {
            const categoria = this.dados[selecao.dataPointIndex]?.categoria;
            if (categoria != null) this.zona.run(() => this.selecionarCategoria.emit(categoria));
          },
        },
      },
      series: this.dados.map((item) => item.valor),
      labels: this.dados.map((item) => rotuloSeguroGrafico(item.categoria ?? 'Demais categorias')),
      dataLabels: { enabled: false },
      stroke: { width: 2, colors: ['#191e24'] },
      plotOptions: {
        pie: {
          donut: {
            size: '72%',
            labels: {
              show: true,
              total: {
                show: true,
                label: 'Total de despesas',
                formatter: () =>
                  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                    somarValores(this.dados.map((item) => item.valor)),
                  ),
              },
            },
          },
        },
      },
      theme: { mode: 'dark' },
      legend: { show: false },
      tooltip: TOOLTIP_APEX,
      colors: this.dados.map((_, i) => CORES_APEX[i % CORES_APEX.length]),
      responsive: [
        { breakpoint: 640, options: { chart: { height: 220 } } },
      ],
    };
  }
}
