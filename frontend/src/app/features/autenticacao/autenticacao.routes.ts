import { Routes } from '@angular/router';
import { EntrarPageComponent } from './pages/entrar.page.component';

export const AUTENTICACAO_ROUTES: Routes = [
  { path: '', component: EntrarPageComponent },
  { path: 'recuperar', component: EntrarPageComponent, data: { fluxo: 'recuperar' } },
  { path: 'criar-conta', component: EntrarPageComponent, data: { fluxo: 'cadastro' } },
];
