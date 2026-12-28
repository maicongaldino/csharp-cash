import { ValorPrivadoComponent } from '../../../../shared/components/valor-privado/valor-privado.component';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { somarValores } from '../../../../shared/utils/monetario.util';

@Component({
  selector: 'app-objetivo-economia-card',
  imports: [ValorPrivadoComponent, CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="cash-panel cash-objetivo-destaque">
      <header>
        <p class="text-sm text-(--texto-secundario)">Meu objetivo financeiro</p>
        <h2 class="mt-1 text-xl font-semibold wrap-break-word">
          {{ nomeObjetivoFinanceiro || 'Objetivo de economia' }}
        </h2>
      </header>
      <div class="cash-objetivo-destaque-corpo">
        <div class="min-w-0 space-y-2">
          <p class="text-sm text-(--texto-secundario)">Total guardado</p>
          <p class="cash-objetivo-destaque-valor font-semibold tabular-nums">
            <app-valor-privado [texto]="dinheiroGuardadoAtual | currency: 'BRL'" />
          </p>
          @if (objetivoFinanceiro > 0) {
            <div class="flex flex-wrap justify-between gap-2 text-sm text-(--texto-secundario)">
              <span
                >Objetivo: <app-valor-privado [texto]="objetivoFinanceiro | currency: 'BRL'"
              /></span>
              <span>{{ progresso() | number: '1.0-1' }}%</span>
            </div>
            <progress
              class="h-3 w-full accent-(--acao-primaria)"
              [value]="progresso()"
              max="100"
              aria-label="Progresso do objetivo de economia"
            ></progress>
          } @else {
            <p class="text-sm text-(--texto-secundario)">
              Defina um objetivo financeiro no planejamento para acompanhar seu progresso.
            </p>
          }
        </div>
        <dl class="cash-indicadores-metricas">
          <div>
            <dt>Meta mensal ({{ metaEconomiaPorcentagem }}%)</dt>
            <dd><app-valor-privado [texto]="valorParaGuardar | currency: 'BRL'" /></dd>
          </div>
          @if (objetivoFinanceiro > 0) {
            <div>
              <dt>Falta para conquistar</dt>
              <dd><app-valor-privado [texto]="valorRestante() | currency: 'BRL'" /></dd>
            </div>
            @if (valorRestante() === 0) {
              <div class="cash-indicadores-fechamento">
                <dt>Situação</dt>
                <dd>Objetivo alcançado!</dd>
              </div>
            } @else if (meses !== null) {
              <div class="cash-indicadores-fechamento">
                <dt>Previsão com o aporte planejado</dt>
                <dd>{{ meses }} {{ meses === 1 ? 'mês' : 'meses' }}</dd>
              </div>
            }
          }
        </dl>
      </div>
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
