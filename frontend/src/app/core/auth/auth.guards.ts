import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { MODO_OPERACAO } from './modo-operacao';
import { SessaoService } from './sessao.service';

export const exigirSessaoGuard: CanActivateFn = async () => {
  const modo = inject(MODO_OPERACAO);
  if (modo !== 'autenticado') return true;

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
  const modo = inject(MODO_OPERACAO);
  const router = inject(Router);
  if (modo !== 'autenticado') {
    return router.createUrlTree(['/dashboard']);
  }

  const sessao = inject(SessaoService);
  if (sessao.estado() === 'desconhecido' || sessao.estado() === 'restaurando') {
    await sessao.restaurar();
  }

  return sessao.autenticada() ? router.createUrlTree(['/dashboard']) : true;
};
