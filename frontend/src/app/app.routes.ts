import { Routes } from '@angular/router';
import {
  apenasVisitanteGuard,
  exigirSessaoGuard,
  inicioPublicoOuDashboardGuard,
} from './core/auth/auth.guards';
import { ShellComponent } from './core/layout/shell/shell.component';

export const APP_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [inicioPublicoOuDashboardGuard],
    children: [],
  },
  {
    path: 'simuladores',
    loadChildren: () =>
      import('./features/simuladores/simuladores.routes').then((m) => m.SIMULADORES_ROUTES),
  },
  {
    path: 'privacidade',
    loadChildren: () =>
      import('./features/simuladores/simuladores.routes').then((m) => m.LEGAL_PRIVACIDADE_ROUTES),
  },
  {
    path: 'termos',
    loadChildren: () =>
      import('./features/simuladores/simuladores.routes').then((m) => m.LEGAL_TERMOS_ROUTES),
  },
  {
    path: 'entrar',
    canActivate: [apenasVisitanteGuard],
    loadChildren: () =>
      import('./features/autenticacao/autenticacao.routes').then((m) => m.AUTENTICACAO_ROUTES),
  },
  {
    path: 'recuperar-acesso',
    canActivate: [apenasVisitanteGuard],
    data: { fluxo: 'recuperar' },
    loadComponent: () =>
      import('./features/autenticacao/pages/entrar.page.component').then(
        (m) => m.EntrarPageComponent,
      ),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [exigirSessaoGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'fixos',
        loadChildren: () => import('./features/fixos/fixos.routes').then((m) => m.FIXOS_ROUTES),
      },
      {
        path: 'transacoes',
        loadChildren: () =>
          import('./features/transacoes/transacoes.routes').then((m) => m.TRANSACOES_ROUTES),
      },
      {
        path: 'carteira',
        loadChildren: () =>
          import('./features/carteira/carteira.routes').then((m) => m.CARTEIRA_ROUTES),
      },
      {
        path: 'planejamento',
        loadChildren: () =>
          import('./features/planejamento/planejamento.routes').then((m) => m.PLANEJAMENTO_ROUTES),
      },
      {
        path: 'configuracoes',
        loadChildren: () =>
          import('./features/configuracoes/configuracoes.routes').then(
            (m) => m.CONFIGURACOES_ROUTES,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
