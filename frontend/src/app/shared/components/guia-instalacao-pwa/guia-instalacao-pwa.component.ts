import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';

export type PlataformaGuiaPwa = 'ios-safari' | 'ios-outro' | 'android' | 'desktop';

@Component({
  selector: 'app-guia-instalacao-pwa',
  imports: [DialogoAdaptativoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './guia-instalacao-pwa.component.css',
  templateUrl: './guia-instalacao-pwa.component.html',
})
export class GuiaInstalacaoPwaComponent {
  @Input() aberto = false;
  @Input() plataforma: PlataformaGuiaPwa = 'desktop';
  @Output() fechar = new EventEmitter<void>();
}
