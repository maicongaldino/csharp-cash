import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterModule } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { ServicoDeAvisos } from '../../services/servico-de-avisos.service';

const CHAVE_SIDEBAR = 'csharp-cash-ui-sidebar-compacta';

@Component({
  selector: 'app-shell',
  imports: [RouterModule, HeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  readonly toast = inject(ServicoDeAvisos);
  readonly compacto = signal(this.lerPreferencia());
  readonly tabs = [
    { id: 'dashboard', label: 'Dashboard', curto: 'Início' },
    { id: 'fixos', label: 'Fixos', curto: 'Fixos' },
    { id: 'transacoes', label: 'Transações', curto: 'Mov.' },
    { id: 'carteira', label: 'Carteira', curto: 'Cartões' },
    { id: 'planejamento', label: 'Planejamento', curto: 'Metas' },
    { id: 'configuracoes', label: 'Configurações', curto: 'Ajustes' },
  ];

  alternarSidebar(): void {
    this.compacto.update((valor) => !valor);
    try {
      localStorage.setItem(CHAVE_SIDEBAR, String(this.compacto()));
    } catch {
      // A preferência continua válida durante esta sessão.
    }
  }

  pularParaConteudo(evento: MouseEvent, conteudo: HTMLElement): void {
    evento.preventDefault();
    conteudo.focus();
    conteudo.scrollIntoView({ block: 'start' });
  }

  private lerPreferencia(): boolean {
    try {
      return localStorage.getItem(CHAVE_SIDEBAR) === 'true';
    } catch {
      return false;
    }
  }
}
