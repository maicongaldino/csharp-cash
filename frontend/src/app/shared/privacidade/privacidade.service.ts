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

  readonly mascara = 'Valor oculto';
  mascarar(texto: string | null): string | null {
    return this.valoresOcultos() && texto
      ? texto.replace(/R\$\s*[\d.]+,\d{2}/g, this.mascara)
      : texto;
  }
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
