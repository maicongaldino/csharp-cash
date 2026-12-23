import { ValorPrivadoComponent } from '../valor-privado/valor-privado.component';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { PainelGraficoComponent } from '../../../design-system/components/painel-grafico/painel-grafico.component';
import type { compararJanelasDespesas } from '../../utils/inteligencia-financeira.util';

@Component({
  selector: 'app-analise-comparativa',
  imports: [ValorPrivadoComponent, CurrencyPipe, DecimalPipe, PainelGraficoComponent],
  templateUrl: './analise-comparativa.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
})
export class AnaliseComparativaComponent {
  readonly comparativo = input.required<ReturnType<typeof compararJanelasDespesas>>();
  readonly categoriaSelecionada = input<string | null>(null);
  readonly selecionarCategoria = output<string>();
}
