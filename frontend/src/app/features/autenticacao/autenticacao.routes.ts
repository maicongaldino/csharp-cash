import { Routes } from '@angular/router';
import { EntrarPageComponent } from './pages/entrar.page.component';
import { RecuperarAcessoPageComponent } from './pages/recuperar-acesso.page.component';

export const AUTENTICACAO_ROUTES: Routes = [
  { path: '', component: EntrarPageComponent },
  { path: 'recuperar', component: RecuperarAcessoPageComponent },
];
