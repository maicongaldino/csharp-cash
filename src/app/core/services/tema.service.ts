import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type TemaInterface = 'escuro' | 'claro';

/** Preferência de apresentação local, independente do banco financeiro. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly documento = inject(DOCUMENT);
  private readonly chave = 'cash.ui.tema';
  private readonly atual = signal<TemaInterface>('escuro');
  readonly tema = this.atual.asReadonly();

  constructor() {
    let tema: TemaInterface = 'escuro';
    try {
      if (localStorage.getItem(this.chave) === 'claro') tema = 'claro';
    } catch {
      // A interface continua disponível sem armazenamento de preferências.
    }
    this.aplicar(tema);
  }

  alterar(tema: TemaInterface): void {
    this.aplicar(tema);
    try {
      localStorage.setItem(this.chave, tema);
    } catch {
      // A alteração permanece válida nesta sessão.
    }
  }

  private aplicar(tema: TemaInterface): void {
    this.documento.documentElement.dataset['tema'] = tema;
    this.documento
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', tema === 'claro' ? '#f5f2fa' : '#100d19');
    this.atual.set(tema);
  }
}
