import {
  Component,
  Input,
  Output,
  EventEmitter,
  ChangeDetectionStrategy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterModule } from '@angular/router';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { TemaService } from '../../services/tema.service';

@Component({
  selector: 'app-header',
  imports: [RouterModule, DialogoAdaptativoComponent],
  host: { class: 'cash-cabecalho-host' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './header.component.html',
})
export class HeaderComponent {
  @Input() tabs: { id: string; label: string; curto: string }[] = [];
  @Input() compacto = false;
  @Input() totalNaoLidos = 0;
  @Output() notificar = new EventEmitter<void>();
  @Output() buscar = new EventEmitter<void>();
  @Output() alternarSidebar = new EventEmitter<void>();

  readonly perfil = signal(false);
  readonly tema = inject(TemaService);
  readonly nomeTemaAlternativo = computed(() =>
    this.tema.tema() === 'escuro' ? 'Ativar tema claro' : 'Ativar tema escuro',
  );

  alternarTema(): void {
    this.tema.alterar(this.tema.tema() === 'escuro' ? 'claro' : 'escuro');
  }
}
