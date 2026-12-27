import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action?: string;
      theme?: 'dark' | 'light' | 'auto';
      language?: string;
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ): string;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_TURNSTILE_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let carregamentoScriptTurnstile: Promise<TurnstileApi> | null = null;

function carregarScriptTurnstile(): Promise<TurnstileApi> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Ambiente sem navegador.'));
  }

  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  if (carregamentoScriptTurnstile) {
    return carregamentoScriptTurnstile;
  }

  carregamentoScriptTurnstile = new Promise<TurnstileApi>((resolve, reject) => {
    const existente = document.querySelector<HTMLScriptElement>(
      `script[src="${SCRIPT_TURNSTILE_URL}"]`,
    );

    const finalizar = () => {
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        carregamentoScriptTurnstile = null;
        reject(new Error('API do Turnstile indisponível após carregamento.'));
      }
    };

    const falhar = () => {
      carregamentoScriptTurnstile = null;
      document.querySelector(`script[src="${SCRIPT_TURNSTILE_URL}"]`)?.remove();
      reject(new Error('Não foi possível carregar a verificação de segurança.'));
    };

    if (existente) {
      existente.addEventListener('load', finalizar, { once: true });
      existente.addEventListener('error', falhar, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = SCRIPT_TURNSTILE_URL;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', finalizar, { once: true });
    script.addEventListener('error', falhar, { once: true });
    document.head.appendChild(script);
  });

  return carregamentoScriptTurnstile;
}

@Component({
  selector: 'app-turnstile-widget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './turnstile-widget.component.css',
  templateUrl: './turnstile-widget.component.html',
})
export class TurnstileWidgetComponent implements OnDestroy {
  private readonly container = viewChild<ElementRef<HTMLElement>>('container');

  readonly siteKey = input.required<string>();
  readonly acao = input('login');
  readonly tema = input<'dark' | 'light'>('dark');
  readonly resetar = input(0);

  readonly tokenAlterado = output<string | null>();
  readonly erroCarregamento = output<string>();

  readonly carregando = signal(true);
  readonly erro = signal('');

  private widgetId: string | null = null;
  private destruido = false;
  private ultimoReset = 0;

  constructor() {
    afterNextRender(() => {
      void this.montarWidget();
    });

    effect(() => {
      const contagem = this.resetar();
      if (contagem > this.ultimoReset) {
        this.ultimoReset = contagem;
        this.redefinirWidget();
      }
    });
  }

  async recarregar(): Promise<void> {
    this.erro.set('');
    this.carregando.set(true);
    this.tokenAlterado.emit(null);
    await this.montarWidget();
  }

  private redefinirWidget(): void {
    this.tokenAlterado.emit(null);
    if (this.widgetId && typeof window !== 'undefined' && window.turnstile) {
      this.erro.set('');
      window.turnstile.reset(this.widgetId);
    }
  }

  private async montarWidget(): Promise<void> {
    const elemento = this.container()?.nativeElement;
    if (!elemento) return;

    try {
      const api = await carregarScriptTurnstile();
      if (this.destruido) return;

      if (this.widgetId) {
        api.remove(this.widgetId);
        this.widgetId = null;
      }

      elemento.replaceChildren();
      this.widgetId = api.render(elemento, {
        sitekey: this.siteKey(),
        action: this.acao(),
        theme: this.tema(),
        language: 'pt-BR',
        callback: (token: string) => {
          this.erro.set('');
          this.tokenAlterado.emit(token);
        },
        'expired-callback': () => {
          this.tokenAlterado.emit(null);
          this.erro.set('Verificação expirada. Confirme novamente para continuar.');
        },
        'error-callback': () => {
          this.tokenAlterado.emit(null);
          this.erro.set('Não foi possível concluir a verificação de segurança. Tente novamente.');
        },
      });
      this.carregando.set(false);
    } catch {
      if (this.destruido) return;
      const mensagem =
        'Não foi possível carregar a verificação de segurança. Verifique sua conexão e tente novamente.';
      this.carregando.set(false);
      this.erro.set(mensagem);
      this.tokenAlterado.emit(null);
      this.erroCarregamento.emit(mensagem);
    }
  }

  ngOnDestroy(): void {
    this.destruido = true;
    if (this.widgetId && typeof window !== 'undefined' && window.turnstile) {
      window.turnstile.remove(this.widgetId);
      this.widgetId = null;
    }
  }
}
