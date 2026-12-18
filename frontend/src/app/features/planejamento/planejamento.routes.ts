import { Routes } from '@angular/router';
import type { PlanejamentoPageComponent } from './pages/planejamento.page.component';

export const PLANEJAMENTO_ROUTES: Routes = [
  {
    path: '',
    canDeactivate: [(pagina: PlanejamentoPageComponent) => pagina.podeSair()],
    loadComponent: () =>
      import('./pages/planejamento.page.component').then((c) => c.PlanejamentoPageComponent),
  },
];
