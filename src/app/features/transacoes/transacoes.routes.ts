import { Routes } from '@angular/router';
import type { TransacoesPageComponent } from './pages/transacoes.page.component';

export const TRANSAcoes_ROUTES: Routes = [
  {
    path: '',
    canDeactivate: [(pagina: TransacoesPageComponent) => pagina.podeSair()],
    loadComponent: () =>
      import('./pages/transacoes.page.component').then((c) => c.TransacoesPageComponent),
  },
];
