import { ChangeDetectionStrategy, Component, Input, signal } from '@angular/core';
import { RouterModule } from '@angular/router';

const CHAVE_MENU = 'csharp-cash:menu-compacto';

@Component({
  selector: 'app-header',
  imports: [RouterModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './header.component.html',
})
export class HeaderComponent {
  @Input() tabs: { id: string; label: string; icone: string }[] = [];
  readonly compacto = signal(this.lerPreferencia());

  alternarMenu(): void {
    this.compacto.update((valor) => !valor);
    try {
      localStorage.setItem(CHAVE_MENU, String(this.compacto()));
    } catch {
      // A preferência é opcional; a navegação continua disponível.
    }
  }

  private lerPreferencia(): boolean {
    try {
      return localStorage.getItem(CHAVE_MENU) === 'true';
    } catch {
      return false;
    }
  }
}
