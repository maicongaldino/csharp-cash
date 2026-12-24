import { Injectable, signal } from '@angular/core';

/** Coordena a abertura global do lançamento rápido de despesa e o destaque do último item salvo. */
@Injectable({ providedIn: 'root' })
export class LancamentoRapidoService {
  readonly aberto = signal(false);
  readonly ultimaTransacaoDestacada = signal<string | null>(null);
  private temporizadorDestaque?: ReturnType<typeof setTimeout>;

  abrir(): void {
    this.aberto.set(true);
  }

  fechar(): void {
    this.aberto.set(false);
  }

  destacarTransacao(id: string): void {
    if (this.temporizadorDestaque) {
      clearTimeout(this.temporizadorDestaque);
    }
    this.ultimaTransacaoDestacada.set(id);
    this.temporizadorDestaque = setTimeout(() => {
      if (this.ultimaTransacaoDestacada() === id) {
        this.ultimaTransacaoDestacada.set(null);
      }
    }, 3200);
  }
}
