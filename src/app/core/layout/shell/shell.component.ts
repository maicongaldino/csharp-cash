import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { ServicoDeAvisos } from '../../services/servico-de-avisos.service';

@Component({
  selector: 'app-shell',
  imports: [CommonModule, RouterModule, HeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  readonly toast: ServicoDeAvisos = inject(ServicoDeAvisos);
  pularParaConteudo(evento: MouseEvent, conteudo: HTMLElement): void {
    evento.preventDefault();
    conteudo.focus();
    conteudo.scrollIntoView({ block: 'start' });
  }

  readonly tabs = [
    { id: 'dashboard', label: 'Visão geral', icone: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z' },
    { id: 'fixos', label: 'Gastos fixos', icone: 'M5 5h14v16H5z M5 10h14 M8 3v4 M16 3v4' },
    { id: 'transacoes', label: 'Transações', icone: 'M3 7h18l-4-4 M21 17H3l4 4 M21 7l-4 4 M3 17l4-4' },
    { id: 'carteira', label: 'Carteira', icone: 'M3 5h18v14H3z M3 10h18 M6 15h4' },
    { id: 'planejamento', label: 'Planejamento', icone: 'M4 20V13 M12 20V4 M20 20V9' },
    { id: 'configuracoes', label: 'Configurações', icone: 'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6' },
  ];
}
