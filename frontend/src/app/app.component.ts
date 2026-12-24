import { TemaService } from './core/services/tema.service';
import { MovimentoService } from './core/services/movimento.service';
import { Component, effect, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { InstalacaoPwaService } from './core/services/instalacao-pwa.service';
import { AtualizacaoPwaService } from './core/services/atualizacao-pwa.service';
import { AppStateService } from './core/services/app-state.service';
import { SessaoService } from './core/auth/sessao.service';

@Component({
  selector: 'app-root',
  imports: [RouterModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (atualizacao.disponivel() || atualizacao.aviso()) {
      <aside
        class="border-b border-slate-700 bg-slate-800 px-4 py-3"
        role="status"
      >
        <div class="cash-container space-y-1 text-sm text-slate-100">
          @if (atualizacao.disponivel()) {
            <p class="font-semibold">Nova versão disponível</p>
            <p>Conclua suas alterações e reabra o C#ASH para usar a nova versão.</p>
          }
          @if (atualizacao.aviso()) {
            <p>{{ atualizacao.aviso() }}</p>
          }
        </div>
      </aside>
    }
    @if (sessao.restaurando()) {
      <main class="min-h-screen bg-slate-950 text-gray-100 flex items-center justify-center p-6">
        <section class="w-full max-w-md space-y-4 text-center">
          <h1 class="text-2xl font-bold">C#ASH</h1>
          <p role="status">Verificando sua sessão…</p>
        </section>
      </main>
    } @else if (sessao.autenticada() && !estado.pronto()) {
      <main class="min-h-screen bg-slate-950 text-gray-100 flex items-center justify-center p-6">
        <section class="w-full max-w-md space-y-4 text-center">
          <h1 class="text-2xl font-bold">C#ASH</h1>
          @if (estado.carregando()) {
            <p role="status">Carregando seus dados financeiros…</p>
          } @else {
            <p role="alert">{{ estado.mensagem() }}</p>
            <button
              type="button"
              class="min-h-11 rounded-lg bg-pink-700 px-4 py-2 focus-visible:outline-solid focus-visible:outline-2"
              (click)="estado.inicializar()"
            >
              Tentar novamente
            </button>
          }
        </section>
      </main>
    } @else {
      <router-outlet />
    }
  `,
})
export class AppComponent {
  readonly sessao = inject(SessaoService);
  readonly estado = inject(AppStateService);
  readonly atualizacao = inject(AtualizacaoPwaService);
  private readonly router = inject(Router);

  constructor() {
    inject(TemaService);
    inject(MovimentoService);
    inject(InstalacaoPwaService);

    effect(() => {
      const estadoSessao = this.sessao.estado();
      const url = this.router.url.split(/[?#]/, 1)[0];
      const emRotaPublica =
        url === '' ||
        url === '/' ||
        url === '/entrar' ||
        url.startsWith('/entrar/') ||
        url === '/recuperar-acesso' ||
        url === '/privacidade' ||
        url === '/termos' ||
        url === '/simuladores' ||
        url.startsWith('/simuladores/');
      if (estadoSessao === 'nao_autenticada' && !emRotaPublica) {
        void this.router.navigateByUrl('/entrar');
      }
    });
  }
}
