import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type PlataformaPwa = 'ios-safari' | 'ios-outro' | 'android' | 'desktop';

interface EventoInstalacaoPwa extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface NavigatorIos extends Navigator {
  readonly standalone?: boolean;
}

const CHAVE_BANNER_DISPENSADO = 'cash:pwa-banner-dispensado:v1';

function permiteInstalacao(evento: Event): evento is EventoInstalacaoPwa {
  return 'prompt' in evento && typeof evento.prompt === 'function' && 'userChoice' in evento;
}

function detectarPlataforma(): PlataformaPwa {
  const ua = navigator.userAgent || '';
  const ehIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ehIos) {
    const ehSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
    return ehSafari ? 'ios-safari' : 'ios-outro';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

function lerBannerDispensado(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_BANNER_DISPENSADO) === '1';
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class InstalacaoPwaService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly modoAplicativo = window.matchMedia('(display-mode: standalone)');
  private evento?: EventoInstalacaoPwa;
  private readonly _instalado = signal(
    this.modoAplicativo.matches || (window.navigator as NavigatorIos).standalone === true,
  );
  private readonly _disponivel = signal(false);
  private readonly _ocupado = signal(false);
  private readonly _mensagem = signal('');
  private readonly _plataforma = signal<PlataformaPwa>(detectarPlataforma());
  private readonly _bannerDispensado = signal(lerBannerDispensado());
  private readonly _guiaAberto = signal(false);

  readonly instalado = this._instalado.asReadonly();
  readonly disponivel = this._disponivel.asReadonly();
  readonly ocupado = this._ocupado.asReadonly();
  readonly mensagem = this._mensagem.asReadonly();
  readonly plataforma = this._plataforma.asReadonly();
  readonly guiaAberto = this._guiaAberto.asReadonly();
  readonly ehIos = computed(
    () => this._plataforma() === 'ios-safari' || this._plataforma() === 'ios-outro',
  );
  readonly podeInstalar = computed(
    () => !this._instalado() && (this._disponivel() || this.ehIos()),
  );
  readonly exibirBannerMobile = computed(
    () =>
      !this._instalado() &&
      !this._bannerDispensado() &&
      (this.ehIos() || (this._plataforma() === 'android' && this._disponivel())),
  );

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
      this._guiaAberto.set(false);
      this._mensagem.set('C#ASH instalado neste dispositivo.');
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

  async solicitarInstalacao(): Promise<void> {
    if (this._instalado()) return;
    if (this._disponivel()) {
      await this.instalar();
      return;
    }
    this._guiaAberto.set(true);
  }

  abrirGuia(): void {
    if (this._instalado()) return;
    this._guiaAberto.set(true);
  }

  fecharGuia(): void {
    this._guiaAberto.set(false);
  }

  dispensarBanner(): void {
    this._bannerDispensado.set(true);
    try {
      window.localStorage.setItem(CHAVE_BANNER_DISPENSADO, '1');
    } catch {
      // Ignora armazenamento indisponível em modo privado restrito.
    }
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
