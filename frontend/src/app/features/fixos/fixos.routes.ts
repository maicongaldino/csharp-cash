import { Routes } from '@angular/router';
import type { FixosPageComponent } from './pages/fixos.page.component';

export const FIXOS_ROUTES: Routes = [
  {
    path: '',
    canDeactivate: [(pagina: FixosPageComponent) => pagina.podeSair()],
    loadComponent: () => import('./pages/fixos.page.component').then((c) => c.FixosPageComponent),
  },
];
