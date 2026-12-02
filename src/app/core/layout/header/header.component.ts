import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-header',
  imports: [RouterModule],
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
}
