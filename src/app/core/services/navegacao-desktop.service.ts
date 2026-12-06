import { Injectable, signal } from '@angular/core';

export type EstiloNavegacaoDesktop = 'superior' | 'dock';

const CHAVE = 'csharp-cash-ui-navegacao-desktop';

@Injectable({ providedIn: 'root' })
export class NavegacaoDesktopService {
  private readonly atual = signal<EstiloNavegacaoDesktop>(this.ler());
  readonly estilo = this.atual.asReadonly();

  alterar(estilo: EstiloNavegacaoDesktop): void {
    this.atual.set(estilo);
    try {
      localStorage.setItem(CHAVE, estilo);
    } catch {
      // A preferência permanece disponível durante a sessão.
    }
  }

  private ler(): EstiloNavegacaoDesktop {
    try {
      return localStorage.getItem(CHAVE) === 'dock' ? 'dock' : 'superior';
    } catch {
      return 'superior';
    }
  }
}
