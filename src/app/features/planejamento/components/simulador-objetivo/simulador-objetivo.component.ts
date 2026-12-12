import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { ConfigUsuario } from '../../../../shared/models/config-usuario.model';
import {
  calcularAporteParaPrazo,
  calcularProjecaoComAporte,
  calcularProjecaoObjetivo,
} from '../../../../shared/utils/objetivo-financeiro.util';

@Component({
  selector: 'app-simulador-objetivo',
  imports: [CurrencyPipe, DecimalPipe],
  templateUrl: './simulador-objetivo.component.html',
  styleUrl: './simulador-objetivo.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SimuladorObjetivoComponent {
  readonly configuracao = input.required<ConfigUsuario>();
  readonly podeAplicar = input(false);
  readonly aplicarPercentual = output<number>();
  readonly modo = signal<'percentual' | 'prazo'>('percentual');
  private readonly percentualSimulado = signal<number | null>(null);
  readonly prazo = signal<number | null>(12);
  readonly percentual = computed(
    () => this.percentualSimulado() ?? this.configuracao().metaEconomiaPorcentagem,
  );
  readonly plano = computed(() => {
    const c = this.configuracao();
    return calcularProjecaoObjetivo(
      c.rendaMensal,
      c.objetivoFinanceiro,
      c.dinheiroGuardadoAtual,
      c.metaEconomiaPorcentagem,
    );
  });
  readonly cenario = computed(() => {
    const c = this.configuracao();
    if (this.modo() === 'percentual') {
      return calcularProjecaoObjetivo(
        c.rendaMensal,
        c.objetivoFinanceiro,
        c.dinheiroGuardadoAtual,
        this.percentual(),
      );
    }
    const prazo = this.prazo();
    if (prazo === null) return null;
    return calcularProjecaoComAporte(
      c.objetivoFinanceiro,
      c.dinheiroGuardadoAtual,
      calcularAporteParaPrazo(c.objetivoFinanceiro, c.dinheiroGuardadoAtual, prazo),
    );
  });
  readonly horizonte = computed(() => Math.max(12, this.plano().meses ?? 0, this.cenario()?.meses ?? 0));
  readonly origemY = computed(() => 130 - 100 * (this.plano().progresso / 100));
  readonly escala = computed(() => (this.cenario()?.meses ?? 0) / this.horizonte());
  readonly diferenca = computed(() => {
    const salvo = this.plano().meses;
    const simulado = this.cenario()?.meses;
    return salvo === null || simulado == null ? null : salvo - simulado;
  });

  alterarPercentual(valor: number): void {
    if (Number.isFinite(valor) && valor >= 0 && valor <= 100) this.percentualSimulado.set(valor);
  }

  alterarPrazo(valor: number): void {
    this.prazo.set(Number.isSafeInteger(valor) && valor >= 1 && valor <= 1200 ? valor : null);
  }

  restaurar(): void {
    this.percentualSimulado.set(null);
    this.prazo.set(12);
    this.modo.set('percentual');
  }
}
