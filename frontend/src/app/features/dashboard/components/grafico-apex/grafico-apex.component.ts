import { ValorPrivadoComponent } from '../../../../shared/components/valor-privado/valor-privado.component';
import { PrivacidadeService } from '../../../../shared/privacidade/privacidade.service';
import { DialogoAdaptativoComponent } from '../../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { BotaoComponent } from '../../../../design-system/components/botao/botao.component';
import { TemaService } from '../../../../core/services/tema.service';
import { MovimentoService } from '../../../../core/services/movimento.service';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  ViewChild,
  inject,
  signal,
  effect,
} from '@angular/core';
import type ApexCharts from 'apexcharts';
import {
  CORES_APEX,
  CORES_APEX_CLARO,
  type OpcoesGrafico,
} from '../../../../core/utils/graficos.util';

@Component({
  selector: 'app-grafico-apex',
  standalone: true,
  imports: [ValorPrivadoComponent, DialogoAdaptativoComponent, BotaoComponent],
  host: { class: 'block w-full min-w-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #grafico
      class="w-full min-w-0 contain-[inline-size]"
      [class.hidden]="somenteDados"
      [attr.aria-label]="titulo"
      role="img"
    ></div>
    @if (linhas().length) {
      <div class="cash-grafico-dados">
        <app-botao
          tipo="texto"
          (aoClicar)="dadosAbertos.set(true)"
        >
          Consultar dados do gráfico
        </app-botao>
      </div>
    }
    @if (dadosAbertos()) {
      <app-dialogo-adaptativo
        [titulo]="'Dados do gráfico: ' + titulo"
        [corpoFocavel]="true"
        (fechar)="dadosAbertos.set(false)"
      >
        <div class="cash-grafico-dados">
          <table>
            <caption class="sr-only">
              Dados de
              {{
                titulo
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">Período ou categoria</th>
                <th scope="col">Valor</th>
              </tr>
            </thead>
            <tbody>
              @for (linha of linhas(); track $index) {
                <tr>
                  <th scope="row">{{ linha.rotulo }}</th>
                  <td><app-valor-privado [texto]="linha.valor" /></td>
                </tr>
              }
            </tbody>
          </table>
          @if (!linhas().length) {
            <p role="status">Nenhum dado disponível.</p>
          }
        </div>
      </app-dialogo-adaptativo>
    }
    @if (erro()) {
      <p
        role="alert"
        class="text-sm text-red-300"
      >
        Não foi possível exibir o gráfico.
      </p>
    }
  `,
})
export class GraficoApexComponent implements AfterViewInit, OnChanges, OnDestroy {
  readonly privacidade = inject(PrivacidadeService);
  private readonly zona = inject(NgZone);
  private readonly tema = inject(TemaService);
  private readonly movimento = inject(MovimentoService);
  @Input({ required: true }) opcoes: OpcoesGrafico = {};
  @Input({ required: true }) titulo = '';
  @Input() somenteDados = false;
  @ViewChild('grafico', { static: true }) private elemento?: ElementRef<HTMLDivElement>;

  readonly erro = signal(false);
  readonly dadosAbertos = signal(false);
  readonly linhas = signal<{ rotulo: string; valor: string }[]>([]);

  private prepararLinhas(): void {
    const series = this.opcoes.series;
    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    const rotulos = this.opcoes.labels ?? this.opcoes.xaxis?.categories ?? [];
    if (!Array.isArray(series) || !Array.isArray(rotulos)) {
      this.linhas.set([]);
      return;
    }
    const dados: { rotulo: string; valor: string }[] = [];
    for (const [i, item] of series.entries()) {
      if (typeof item === 'number') {
        if (!Number.isFinite(item)) continue;
        dados.push({ rotulo: String(rotulos[i] ?? i + 1), valor: moeda.format(item) });
      } else if (item && Array.isArray(item.data)) {
        for (const [j, valor] of item.data.entries()) {
          if (valor !== null && (typeof valor !== 'number' || !Number.isFinite(valor))) continue;
          const rotulo = String(rotulos[j] ?? j + 1);
          const serie = series.length > 1 && item.name ? item.name + ' — ' : '';
          dados.push({
            rotulo: serie + rotulo,
            valor: valor === null ? 'Sem registros' : moeda.format(valor),
          });
        }
      }
    }
    this.linhas.set(dados);
  }
  private grafico?: ApexCharts;
  private fila = Promise.resolve();
  private pronto = false;
  private destruido = false;
  private revisao = 0;
  private larguraGrafico = 0;
  private observador?: ResizeObserver;

  constructor() {
    effect(() => {
      this.privacidade.valoresOcultos();
      this.tema.tema();
      this.movimento.reduzido();
      if (this.pronto) this.atualizar();
    });
  }

  ngAfterViewInit(): void {
    this.pronto = true;
    const elemento = this.elemento?.nativeElement;
    if (elemento) {
      this.zona.runOutsideAngular(() => {
        this.observador = new ResizeObserver(() => {
          if (elemento.clientWidth !== this.larguraGrafico) this.atualizar();
        });
        this.observador.observe(elemento);
      });
    }
    this.atualizar();
  }

  ngOnChanges(): void {
    this.prepararLinhas();
    if (this.pronto) this.atualizar();
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.observador?.disconnect();
    this.revisao++;
    this.zona.runOutsideAngular(() => {
      void this.fila.finally(() => this.liberarGrafico()).catch(() => undefined);
    });
  }

  /** Serializa renderização e atualização, descartando configurações obsoletas. */
  private atualizar(): void {
    const largura = this.elemento?.nativeElement.clientWidth ?? 0;
    if (this.destruido || this.somenteDados || largura <= 0) return;
    this.larguraGrafico = largura;
    const revisao = ++this.revisao;
    const oculto = this.privacidade.valoresOcultos();
    const reduzir = oculto || this.movimento.reduzido();
    const estilos = getComputedStyle(document.documentElement);
    const modo = this.tema.tema() === 'claro' ? 'light' : 'dark';
    const opcoes: OpcoesGrafico = {
      ...this.opcoes,
      chart: {
        ...this.opcoes.chart,
        width: largura,
        redrawOnParentResize: false,
        redrawOnWindowResize: false,
        background: 'transparent',
        foreColor: estilos.getPropertyValue('--texto-secundario').trim(),
        animations: {
          enabled: !reduzir,
          speed: 220,
          animateGradually: { enabled: false },
          dynamicAnimation: { enabled: !reduzir, speed: 180 },
        },
      },
      colors: this.opcoes.colors?.map((cor: unknown) => {
        if (modo !== 'light' || typeof cor !== 'string') return cor;
        const indice = CORES_APEX.indexOf(cor);
        return indice < 0 ? cor : CORES_APEX_CLARO[indice];
      }),
      ...(this.opcoes.chart?.type === 'donut'
        ? {
            stroke: {
              ...this.opcoes.stroke,
              colors: [estilos.getPropertyValue('--superficie').trim()],
            },
          }
        : {}),
      theme: { ...this.opcoes.theme, mode: modo },
      tooltip: { ...this.opcoes.tooltip, theme: modo },
      grid: {
        ...this.opcoes.grid,
        borderColor: estilos.getPropertyValue('--borda-superficie').trim(),
      },
      noData: { text: 'Sem dados para este gráfico' },
    };

    if (oculto) {
      const series = this.opcoes.series ?? [];
      const valores = series.flatMap((item) =>
        typeof item === 'number' ? [item] : item.data.map(Number),
      );
      const escala = Math.max(1, ...valores.map(Math.abs));
      const relativo = (valor: number) => Math.round((valor / escala) * 100);
      opcoes.series = series.map((item) =>
        typeof item === 'number'
          ? relativo(item)
          : { ...item, data: item.data.map((v) => (v === null ? null : relativo(Number(v)))) },
      ) as OpcoesGrafico['series'];
      opcoes.tooltip = { enabled: false };
      opcoes.yaxis = { labels: { show: false } };
      opcoes.dataLabels = { enabled: false };
      if (opcoes.chart?.type === 'donut')
        opcoes.plotOptions = { pie: { donut: { labels: { show: false } } } };
    }
    this.zona.runOutsideAngular(() => {
      this.fila = this.fila
        .then(async () => {
          if (this.destruido || revisao !== this.revisao || !this.elemento) return;
          if (this.privado !== oculto) {
            this.liberarGrafico();
            this.privado = oculto;
          }
          if (!this.grafico) {
            const { default: Construtor } = await import('apexcharts');
            if (this.destruido || revisao !== this.revisao) return;
            this.grafico = new Construtor(this.elemento.nativeElement, opcoes);
            await this.grafico.render();
          } else {
            await this.grafico.updateOptions(opcoes, false, !reduzir, false);
          }
          if (!this.destruido) this.zona.run(() => this.erro.set(false));
        })
        .catch(() => {
          this.liberarGrafico();
          if (!this.destruido) this.zona.run(() => this.erro.set(true));
        });
    });
  }

  private privado = false;
  private liberarGrafico(): void {
    const grafico = this.grafico;
    this.grafico = undefined;
    grafico?.destroy();
  }
}
