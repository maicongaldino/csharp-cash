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
} from '@angular/core';
import type ApexCharts from 'apexcharts';
import type { OpcoesGrafico } from '../../../../core/utils/graficos.util';

@Component({
  selector: 'app-grafico-apex',
  standalone: true,
  host: { class: 'block w-full min-w-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #grafico
      class="w-full min-w-0 [contain:inline-size]"
      [attr.aria-label]="titulo"
      role="img"
    ></div>
    @if (erro()) {
      <p role="alert" class="text-sm text-red-300">Não foi possível exibir o gráfico.</p>
    }
  `,
})
export class GraficoApexComponent implements AfterViewInit, OnChanges, OnDestroy {
  private readonly zona = inject(NgZone);
  @Input({ required: true }) opcoes: OpcoesGrafico = {};
  @Input({ required: true }) titulo = '';
  @ViewChild('grafico', { static: true }) private elemento?: ElementRef<HTMLDivElement>;

  readonly erro = signal(false);
  private grafico?: ApexCharts;
  private fila = Promise.resolve();
  private pronto = false;
  private destruido = false;
  private revisao = 0;

  ngAfterViewInit(): void {
    this.pronto = true;
    this.atualizar();
  }

  ngOnChanges(): void {
    if (this.pronto) this.atualizar();
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.revisao++;
    this.zona.runOutsideAngular(() => {
      void this.fila.finally(() => this.liberarGrafico()).catch(() => undefined);
    });
  }

  /** Serializa renderização e atualização, descartando configurações obsoletas. */
  private atualizar(): void {
    const revisao = ++this.revisao;
    const opcoes = this.opcoes;
    this.zona.runOutsideAngular(() => {
      this.fila = this.fila
        .then(async () => {
          if (this.destruido || revisao !== this.revisao || !this.elemento) return;
          if (!this.grafico) {
            const { default: Construtor } = await import('apexcharts');
            if (this.destruido || revisao !== this.revisao) return;
            this.grafico = new Construtor(this.elemento.nativeElement, opcoes);
            await this.grafico.render();
          } else {
            await this.grafico.updateOptions(opcoes, false, false, false);
          }
          if (!this.destruido) this.zona.run(() => this.erro.set(false));
        })
        .catch(() => {
          this.liberarGrafico();
          if (!this.destruido) this.zona.run(() => this.erro.set(true));
        });
    });
  }

  private liberarGrafico(): void {
    const grafico = this.grafico;
    this.grafico = undefined;
    grafico?.destroy();
  }
}
