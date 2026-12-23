import { ValorPrivadoComponent } from '../../../../shared/components/valor-privado/valor-privado.component';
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
  imports: [
    ValorPrivadoComponent,
    GraficoApexComponent,
    PainelGraficoComponent,
    CurrencyPipe,
    DecimalPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './grafico-donut-apex.component.css',
  template: `
    <app-painel-grafico
      class="flex flex-col gap-3"
      [titulo]="titulo"
    >
      @if (dados.length === 1) {
        @if (dados[0]; as item) {
          <div class="cash-donut-unica">
            <p class="font-medium">Uma categoria registrada</p>
            <strong class="cash-analise-valor"
              ><app-valor-privado [texto]="item.valor | currency: 'BRL'"
            /></strong>
            @if (item.categoria !== null) {
              <button
                type="button"
                class="cash-donut-categoria"
                [attr.aria-pressed]="categoriaSelecionada === item.categoria"
                (click)="selecionarCategoria.emit(item.categoria)"
              >
                <span>{{ item.categoria }} · {{ item.percentual | number: '1.0-1' }}%</span>
                <span
                  class="cash-donut-barra"
                  aria-hidden="true"
                >
                  <span
                    [style.width.%]="item.percentual"
                    [style.background]="cores()[0]"
                  ></span>
                </span>
              </button>
            } @else {
              <p>Demais categorias · {{ item.percentual | number: '1.0-1' }}%</p>
            }
            <p class="text-sm text-(--texto-secundario)">
              A distribuição ganhará detalhes conforme você registrar outras categorias.
            </p>
          </div>
          <app-grafico-apex
            [opcoes]="opcoes"
            [titulo]="titulo"
            [somenteDados]="true"
          />
        }
      } @else if (dados.length > 1) {
        <div class="cash-donut-composicao">
          <app-grafico-apex
            [opcoes]="opcoes"
            [titulo]="titulo"
          />
          <div class="cash-donut-legenda">
            @for (item of dados; track item.categoria; let i = $index) {
              @if (item.categoria !== null) {
                <button
                  type="button"
                  class="cash-grupo-grafico cash-donut-categoria"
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
                  <span class="cash-donut-valores tabular-nums">
                    <strong>{{ item.percentual | number: '1.0-1' }}%</strong>
                    <small><app-valor-privado [texto]="item.valor | currency: 'BRL'" /></small>
                  </span>
                  <span
                    class="cash-donut-barra"
                    aria-hidden="true"
                  >
                    <span
                      [style.width.%]="item.percentual"
                      [style.background]="cores()[i % cores().length]"
                    ></span>
                  </span>
                </button>
              } @else {
                <p class="flex items-center gap-2 text-sm text-(--texto-secundario)">
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full"
                    [style.background]="cores()[i % cores().length]"
                    aria-hidden="true"
                  ></span>
                  Demais categorias: <app-valor-privado [texto]="item.valor | currency: 'BRL'" /> ·
                  {{ item.percentual | number: '1.0-1' }}%
                </p>
              }
            }
          </div>
        </div>
        @if (categoriaAtiva; as categoria) {
          <p class="text-sm font-medium">
            {{ categoria.categoria }} representa {{ categoria.percentual | number: '1.0-1' }}% das
            despesas deste período e dos demais filtros.
          </p>
        } @else {
          <p class="text-xs text-(--texto-secundario)">
            Selecione uma categoria para filtrar as movimentações.
          </p>
        }
      } @else {
        <p class="text-sm text-(--texto-secundario)">Nenhuma despesa neste recorte.</p>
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

  get categoriaAtiva() {
    return this.dados.find((item) => item.categoria === this.categoriaSelecionada);
  }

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
              name: { fontSize: '12px' },
              value: { fontSize: '15px' },
              total: {
                show: true,
                label: 'Total',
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
      responsive: [{ breakpoint: 640, options: { chart: { height: 220 } } }],
    };
  }
}
