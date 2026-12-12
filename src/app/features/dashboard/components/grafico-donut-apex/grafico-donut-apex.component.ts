import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import {
  ChangeDetectionStrategy,
  Component,
  Input,
  NgZone,
  OnChanges,
  inject,
  output,
} from '@angular/core';
import {
  CORES_APEX,
  rotuloSeguroGrafico,
  TOOLTIP_APEX,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { distribuicaoDespesas } from '../../../../shared/utils/inteligencia-financeira.util';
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
      @for (item of dados; track item.categoria) {
        @if (item.categoria !== null) {
          <button
            type="button"
            class="cash-grupo-grafico min-h-11 w-full text-left"
            [attr.aria-pressed]="categoriaSelecionada === item.categoria"
            (click)="selecionarCategoria.emit(item.categoria)"
          >
            <span class="min-w-0 wrap-break-word">{{ item.categoria }}</span>
            <span class="text-right tabular-nums"
              >{{ item.valor | currency: 'BRL' }} · {{ item.percentual | number: '1.0-1' }}%</span
            >
          </button>
        } @else {
          <p class="text-sm text-(--texto-secundario)">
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
