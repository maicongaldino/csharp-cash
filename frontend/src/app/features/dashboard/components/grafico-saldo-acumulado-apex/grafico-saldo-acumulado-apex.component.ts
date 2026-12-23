import { ValorPrivadoComponent } from '../../../../shared/components/valor-privado/valor-privado.component';
import { PainelGraficoComponent } from '../../../../design-system/components/painel-grafico/painel-grafico.component';
import { ChangeDetectionStrategy, Component, Input, OnChanges, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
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
  imports: [ValorPrivadoComponent, CurrencyPipe, GraficoApexComponent, PainelGraficoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-painel-grafico
      class="flex flex-col gap-3"
      [titulo]="titulo"
      descricao="Receitas menos despesas registradas. Não representa saldo bancário."
    >
      @if (saldo !== null) {
        <div>
          <p class="text-sm text-(--texto-secundario)">Saldo registrado</p>
          <strong
            class="cash-analise-valor"
            [style.color]="saldo < 0 ? 'var(--cor-erro)' : 'var(--cor-sucesso)'"
          >
            <app-valor-privado [texto]="saldo | currency: 'BRL'" />
          </strong>
        </div>
        <app-grafico-apex
          [opcoes]="opcoes"
          [titulo]="titulo"
        />
      } @else {
        <p class="text-sm text-(--texto-secundario)">Nenhuma movimentação neste recorte.</p>
      }
    </app-painel-grafico>
  `,
})
export class GraficoSaldoAcumuladoApexComponent implements OnChanges {
  private readonly analytics = inject(AnaliseFinanceiraService);
  @Input() transacoes: Transacao[] = [];
  @Input() titulo = 'Saldo Acumulado no Mês';
  opcoes: OpcoesGrafico = {};

  saldo: number | null = null;

  ngOnChanges(): void {
    const dados = this.analytics.saldoAcumuladoMensal(this.transacoes);
    this.saldo = dados.at(-1)?.valor ?? null;
    const minimo = dados.reduce((limite, item) => Math.min(limite, item.valor), 0);
    const maximo = dados.reduce((limite, item) => Math.max(limite, item.valor), 0);
    const moeda = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      notation: 'compact',
      maximumFractionDigits: 1,
    });
    this.opcoes = {
      chart: { type: 'line', height: 300, toolbar: { show: false }, redrawOnParentResize: true },
      series: [{ name: 'Saldo', data: dados.map((item) => item.valor) }],
      xaxis: {
        categories: dados.map((item) => item.label),
        tickAmount: 6,
        labels: { rotate: -45 },
      },
      yaxis: {
        min: minimo,
        max: minimo === maximo ? 1 : maximo,
        forceNiceScale: true,
        labels: { formatter: (valor) => moeda.format(valor) },
      },
      stroke: { curve: 'straight', width: 3 },
      tooltip: TOOLTIP_APEX,
      grid: GRID_APEX,
      theme: TEMA_APEX,
      colors: [CORES_APEX[0]],
      markers: { size: 5, strokeWidth: 2 },
      annotations: {
        yaxis: [{ y: 0, borderColor: '#80808a', strokeDashArray: 0 }],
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
