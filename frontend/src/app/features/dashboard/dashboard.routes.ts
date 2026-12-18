import { Routes } from '@angular/router';
import type { DashboardPageComponent } from './pages/dashboard.page.component';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    canDeactivate: [(pagina: DashboardPageComponent) => pagina.podeSair()],
    loadComponent: () =>
      import('./pages/dashboard.page.component').then((c) => c.DashboardPageComponent),
  },
];
