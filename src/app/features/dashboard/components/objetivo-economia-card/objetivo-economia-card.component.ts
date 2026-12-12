import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { somarValores } from '../../../../shared/utils/monetario.util';

@Component({
  selector: 'app-objetivo-economia-card',
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="cash-panel space-y-4">
      <h2 class="text-lg font-semibold text-white wrap-break-word">
        {{ nomeObjetivoFinanceiro || 'Objetivo de economia' }}
      </h2>
      <div class="flex flex-wrap justify-between gap-2 text-sm text-slate-400">
        <span>Meta mensal ({{ metaEconomiaPorcentagem }}%)</span>
        <span class="break-all font-semibold text-white tabular-nums">
          {{ valorParaGuardar | currency: 'BRL' }}
        </span>
      </div>
      <div class="space-y-1 border-t border-slate-700 pt-4">
        <p class="text-sm text-slate-400">Total guardado</p>
        <p class="break-all text-2xl font-semibold text-purple-300 tabular-nums">
          {{ dinheiroGuardadoAtual | currency: 'BRL' }}
        </p>
      </div>
      @if (objetivoFinanceiro > 0) {
        <div class="flex flex-wrap justify-between gap-2 text-sm text-slate-400">
          <span>Objetivo: {{ objetivoFinanceiro | currency: 'BRL' }}</span>
          <span>{{ progresso() | number: '1.0-1' }}%</span>
        </div>
        <progress
          class="h-3 w-full accent-purple-500"
          [value]="progresso()"
          max="100"
          aria-label="Progresso do objetivo de economia"
        ></progress>
        <p class="text-sm text-slate-400">
          @if (valorRestante() > 0) {
            Falta {{ valorRestante() | currency: 'BRL' }} para atingir o objetivo.
            @if (meses !== null) {
              Previsão: {{ meses }} {{ meses === 1 ? 'mês' : 'meses' }} com o aporte planejado.
            }
          } @else {
            Objetivo alcançado!
          }
        </p>
      } @else {
        <p class="text-sm text-slate-400">
          Defina um objetivo financeiro no planejamento para acompanhar seu progresso.
        </p>
      }
      <a
        routerLink="/planejamento"
        class="cash-resumo-link"
        >Acompanhar no planejamento</a
      >
    </section>
  `,
})
export class ObjetivoEconomiaCardComponent {
  @Input() metaEconomiaPorcentagem = 0;
  @Input() valorParaGuardar = 0;
  @Input() dinheiroGuardadoAtual = 0;
  @Input() objetivoFinanceiro = 0;
  @Input() nomeObjetivoFinanceiro = '';
  @Input() meses: number | null = null;
  @Input() porcentagemConquista = 0;

  progresso(): number {
    return Math.max(0, Math.min(100, this.porcentagemConquista));
  }

  valorRestante(): number {
    return Math.max(0, somarValores([this.objetivoFinanceiro, -this.dinheiroGuardadoAtual]));
  }
}
