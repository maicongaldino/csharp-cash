import { ValorPrivadoComponent } from '../valor-privado/valor-privado.component';
import { inject } from '@angular/core';
import { PrivacidadeService } from '../../privacidade/privacidade.service';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { PainelGraficoComponent } from '../../../design-system/components/painel-grafico/painel-grafico.component';
import { somarValores } from '../../utils/monetario.util';
import type { intensidadeHistorica } from '../../utils/inteligencia-financeira.util';

@Component({
  selector: 'app-mapa-despesas',
  imports: [ValorPrivadoComponent, CurrencyPipe, DatePipe, PainelGraficoComponent],
  templateUrl: './mapa-despesas.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
})
export class MapaDespesasComponent {
  readonly privacidade = inject(PrivacidadeService);
  readonly mapasExibidos = input.required<ReturnType<typeof intensidadeHistorica>>();
  readonly visaoMapa = input.required<'mensal' | 'historico'>();
  readonly dataSelecionada = input<string | null>(null);
  readonly alterarVisao = output<'mensal' | 'historico'>();
  readonly selecionarDia = output<string>();
  readonly consultarDia = output<string>();
  readonly diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  private readonly dias = computed(() => this.mapasExibidos().flatMap((mes) => mes.dias));
  private readonly focoPorMes = signal<Record<string, string>>({});
  private readonly moeda = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
  private readonly data = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' });
  private readonly competencia = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  readonly meses = computed(() =>
    this.mapasExibidos().map((mes) => ({
      ...mes,
      rotulo: this.rotuloMes(mes.competencia),
      total: somarValores(mes.dias.map((dia) => dia.total ?? 0)),
    })),
  );
  readonly totalRegistrado = computed(() => somarValores(this.dias().map((dia) => dia.total ?? 0)));
  readonly diasComDespesas = computed(() => this.dias().filter((dia) => dia.total !== null).length);

  private rotuloMes(competencia: string): string {
    const rotulo = this.competencia.format(new Date(competencia + '-01T12:00:00'));
    return rotulo.charAt(0).toUpperCase() + rotulo.slice(1);
  }

  formatarValorDia(total: number): string {
    return this.moeda.format(total);
  }

  numeroDia(data: string): number {
    return Number(data.slice(8));
  }

  contextoDia(data: string, total: number | null): string {
    const dataCompleta = this.data.format(new Date(data + 'T12:00:00'));
    if (total === null) return dataCompleta + ' — Sem registros';
    if (this.visaoMapa() === 'mensal') return dataCompleta;
    return (
      dataCompleta +
      ' — ' +
      (this.privacidade.valoresOcultos()
        ? this.privacidade.descricao
        : this.formatarValorDia(total))
    );
  }

  diaFocavel(mes: string, data: string, primeiro: string | undefined): number {
    const selecionada = this.dataSelecionada();
    const foco = this.focoPorMes()[mes] ?? (selecionada?.startsWith(mes) ? selecionada : primeiro);
    return foco === data ? 0 : -1;
  }

  registrarFoco(mes: string, data: string): void {
    this.focoPorMes.update((atual) => ({ ...atual, [mes]: data }));
  }

  navegarDias(evento: KeyboardEvent): void {
    const botao = evento.currentTarget;
    if (!(botao instanceof HTMLButtonElement)) return;
    const mes = botao.closest('.cash-mapa-mes');
    const dias = Array.from(mes?.querySelectorAll<HTMLButtonElement>('button[data-data]') ?? []);
    const indice = dias.indexOf(botao);
    const destinos: Record<string, number> = {
      ArrowLeft: indice - 1,
      ArrowRight: indice + 1,
      ArrowUp: indice - 7,
      ArrowDown: indice + 7,
      Home: 0,
      End: dias.length - 1,
    };
    const destino = destinos[evento.key];
    if (destino === undefined) return;
    evento.preventDefault();
    evento.stopPropagation();
    dias[Math.max(0, Math.min(dias.length - 1, destino))]?.focus();
  }

  readonly diaMapaSelecionado = computed(() =>
    this.dias().find((dia) => dia.data === this.dataSelecionada()),
  );
  readonly diasMaioresGastos = computed(() =>
    this.dias()
      .filter((dia) => dia.total !== null)
      .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || a.data.localeCompare(b.data))
      .slice(0, 3),
  );
}
