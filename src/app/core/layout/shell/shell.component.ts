import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { ServicoDeAvisos } from '../../services/servico-de-avisos.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, HeaderComponent],
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  readonly toast: ServicoDeAvisos = inject(ServicoDeAvisos);
  tabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'fixos', label: 'Fixos' },
    { id: 'transacoes', label: 'Transações' },
    { id: 'carteira', label: 'Carteira' },
    { id: 'planejamento', label: 'Planejamento' },
    { id: 'configuracoes', label: 'Configurações' },
  ];

}
