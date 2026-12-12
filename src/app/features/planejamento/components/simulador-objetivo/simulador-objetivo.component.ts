import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal, type OnInit } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { PainelComponent } from '../../../../design-system/components/painel/painel.component';
import { InputMoedaComponent } from '../../../../shared/components/input-moeda/input-moeda.component';
import { valorMonetarioValido } from '../../../../shared/utils/validacao-financeira.util';
import type { ConfigUsuario } from '../../../../shared/models/config-usuario.model';
import {
  calcularAporteParaPrazo,
  calcularPercentualParaAporte,
  calcularProjecaoComAporte,
  calcularProjecaoObjetivo,
} from '../../../../shared/utils/objetivo-financeiro.util';

@Component({
  selector: 'app-simulador-objetivo',
  imports: [CurrencyPipe, DecimalPipe, ReactiveFormsModule, InputMoedaComponent, PainelComponent],
  templateUrl: './simulador-objetivo.component.html',
  styleUrl: './simulador-objetivo.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SimuladorObjetivoComponent implements OnInit {
  readonly configuracao = input.required<ConfigUsuario>();
  readonly podeAplicar = input(false);
  readonly aplicarPercentual = output<number>();
  readonly modo = signal<'percentual' | 'prazo'>('percentual');
  private readonly percentualSimulado = signal<number | null>(null);
  readonly prazo = signal<number | null>(12);
  readonly rendaSimulada = new FormControl<number | null>(null);
  readonly alvoSimulado = new FormControl<number | null>(null);
  readonly saldoSimulado = new FormControl<number | null>(null);
  private readonly renda = toSignal(this.rendaSimulada.valueChanges, { initialValue: null });
  private readonly alvo = toSignal(this.alvoSimulado.valueChanges, { initialValue: null });
  private readonly saldo = toSignal(this.saldoSimulado.valueChanges, { initialValue: null });
  readonly base = computed(() => {
    const rendaMensal = this.renda();
    const objetivoFinanceiro = this.alvo();
    const dinheiroGuardadoAtual = this.saldo();
    if (!valorMonetarioValido(rendaMensal) || !valorMonetarioValido(objetivoFinanceiro) || !valorMonetarioValido(dinheiroGuardadoAtual)) return null;
    return { rendaMensal, objetivoFinanceiro, dinheiroGuardadoAtual };
  });
  readonly comparavel = computed(() => {
    const base = this.base();
    const salvo = this.configuracao();
    return !!base && base.rendaMensal === salvo.rendaMensal && base.objetivoFinanceiro === salvo.objetivoFinanceiro && base.dinheiroGuardadoAtual === salvo.dinheiroGuardadoAtual;
  });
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
    const c = this.base();
    if (!c) return null;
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
  readonly escalaPlano = computed(() => (this.plano().meses ?? 0) / this.horizonte());
  readonly percentualAplicavel = computed(() => {
    if (!this.comparavel()) return null;
    if (this.modo() === 'percentual') return this.percentual();
    const resultado = this.cenario();
    if (resultado?.estado !== 'projetavel') return null;
    return calcularPercentualParaAporte(this.configuracao().rendaMensal, resultado.aporteMensal);
  });
  readonly origemY = computed(() => 130 - (this.cenario()?.progresso ?? 0));
  readonly escala = computed(() => (this.cenario()?.meses ?? 0) / this.horizonte());
  readonly diferenca = computed(() => {
    if (!this.comparavel()) return null;
    const salvo = this.plano().meses;
    const simulado = this.cenario()?.meses;
    return salvo === null || simulado == null ? null : salvo - simulado;
  });

  aplicarAoPlano(): void {
    const percentual = this.percentualAplicavel();
    if (percentual !== null && this.podeAplicar() && percentual !== this.configuracao().metaEconomiaPorcentagem) {
      this.aplicarPercentual.emit(percentual);
    }
  }

  alterarPercentual(valor: number): void {
    if (Number.isFinite(valor) && valor >= 0 && valor <= 100) this.percentualSimulado.set(valor);
  }

  alterarPrazo(valor: number): void {
    this.prazo.set(Number.isSafeInteger(valor) && valor >= 1 && valor <= 1200 ? valor : null);
  }

  ngOnInit(): void {
    this.restaurar();
  }

  restaurar(): void {
    const salvo = this.configuracao();
    this.rendaSimulada.setValue(salvo.rendaMensal);
    this.alvoSimulado.setValue(salvo.objetivoFinanceiro);
    this.saldoSimulado.setValue(salvo.dinheiroGuardadoAtual);
    this.percentualSimulado.set(null);
    this.prazo.set(12);
    this.modo.set('percentual');
  }
}
