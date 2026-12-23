import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PrivacidadeService {
  private readonly chave = 'cash.ui.ocultar-valores';
  private readonly ativa = signal(false);
  readonly valoresOcultos = this.ativa.asReadonly();

  constructor() {
    try {
      this.ativa.set(localStorage.getItem(this.chave) === 'true');
    } catch {
      // A preferência continua disponível nesta sessão.
    }
  }

  readonly mascara = 'R$ •••••';
  readonly descricao = 'Valor oculto';

  alternar(): void {
    const ativa = !this.ativa();
    this.ativa.set(ativa);
    try {
      localStorage.setItem(this.chave, String(ativa));
    } catch {
      // A preferência continua disponível nesta sessão.
    }
  }
}
