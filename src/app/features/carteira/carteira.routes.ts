import { Routes } from '@angular/router';
import type { CarteiraPageComponent } from './pages/carteira.page.component';

export const CARTEIRA_ROUTES: Routes = [
  {
    path: '',
    canDeactivate: [(pagina: CarteiraPageComponent) => pagina.podeSair()],
    loadComponent: () =>
      import('./pages/carteira.page.component').then((c) => c.CarteiraPageComponent),
  },
];
