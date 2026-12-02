import { DestroyRef, Injectable, inject, signal } from '@angular/core';

interface EventoInstalacaoPwa extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function permiteInstalacao(evento: Event): evento is EventoInstalacaoPwa {
  return 'prompt' in evento && typeof evento.prompt === 'function' && 'userChoice' in evento;
}

@Injectable({ providedIn: 'root' })
export class InstalacaoPwaService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly modoAplicativo = window.matchMedia('(display-mode: standalone)');
  private evento?: EventoInstalacaoPwa;
  private readonly _instalado = signal(this.modoAplicativo.matches);
  private readonly _disponivel = signal(false);
  private readonly _ocupado = signal(false);
  private readonly _mensagem = signal('');

  readonly instalado = this._instalado.asReadonly();
  readonly disponivel = this._disponivel.asReadonly();
  readonly ocupado = this._ocupado.asReadonly();
  readonly mensagem = this._mensagem.asReadonly();

  constructor() {
    const aoPermitir = (evento: Event): void => {
      if (!permiteInstalacao(evento) || this.instalado()) return;
      evento.preventDefault();
      this.evento = evento;
      this._disponivel.set(true);
      this._mensagem.set('');
    };
    const aoInstalar = (): void => {
      this.evento = undefined;
      this._disponivel.set(false);
      this._instalado.set(true);
      this._mensagem.set('C#ASH instalado neste navegador.');
    };
    const aoAlterarModo = (evento: MediaQueryListEvent): void => {
      if (evento.matches) aoInstalar();
    };

    window.addEventListener('beforeinstallprompt', aoPermitir);
    window.addEventListener('appinstalled', aoInstalar);
    this.modoAplicativo.addEventListener('change', aoAlterarModo);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('beforeinstallprompt', aoPermitir);
      window.removeEventListener('appinstalled', aoInstalar);
      this.modoAplicativo.removeEventListener('change', aoAlterarModo);
    });
  }

  async instalar(): Promise<void> {
    const evento = this.evento;
    if (!evento || this.ocupado() || this.instalado()) return;
    this.evento = undefined;
    this._disponivel.set(false);
    this._ocupado.set(true);
    this._mensagem.set('');
    try {
      await evento.prompt();
      const escolha = await evento.userChoice;
      if (!this.instalado()) {
        this._mensagem.set(
          escolha.outcome === 'accepted'
            ? 'Solicitação aceita. Aguarde a confirmação do navegador.'
            : 'Instalação cancelada. Você pode continuar usando o C#ASH normalmente.',
        );
      }
    } catch {
      this._mensagem.set('Não foi possível abrir a instalação. Use o menu do navegador.');
    } finally {
      this._ocupado.set(false);
    }
  }
}
