import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { SessaoService } from './sessao.service';

export const exigirSessaoGuard: CanActivateFn = async () => {
  const sessao = inject(SessaoService);
  const router = inject(Router);

  if (sessao.estado() === 'desconhecido' || sessao.estado() === 'restaurando') {
    await sessao.restaurar();
  }

  if (sessao.autenticada()) return true;

  return router.createUrlTree(
    ['/entrar'],
    sessao.indisponivel() ? { queryParams: { motivo: 'indisponivel' } } : undefined,
  );
};

export const apenasVisitanteGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const sessao = inject(SessaoService);

  if (sessao.estado() === 'desconhecido' || sessao.estado() === 'restaurando') {
    await sessao.restaurar();
  }

  return sessao.autenticada() ? router.createUrlTree(['/dashboard']) : true;
};

export const inicioPublicoOuDashboardGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const sessao = inject(SessaoService);

  if (sessao.estado() === 'desconhecido' || sessao.estado() === 'restaurando') {
    await sessao.restaurar();
  }

  return router.createUrlTree([sessao.autenticada() ? '/dashboard' : '/simuladores']);
};
