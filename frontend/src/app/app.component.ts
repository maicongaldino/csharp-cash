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
  styleUrl: './app.component.css',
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
    @if (sessao.restaurando() || (sessao.autenticada() && !estado.pronto())) {
      <main class="cash-splash">
        <section
          class="cash-splash-card"
          aria-label="Inicialização do C#ASH"
        >
          <div
            class="cash-splash-emblema"
            [attr.data-erro]="!sessao.restaurando() && !estado.carregando()"
            aria-hidden="true"
          >
            <span class="cash-splash-orbita"></span>
            <span class="cash-splash-orbita cash-splash-orbita-interna"></span>
            <span class="cash-splash-marca">C#</span>
          </div>

          <div class="cash-splash-texto">
            <h1 class="cash-splash-titulo">C<span class="cash-splash-acento">#</span>ASH</h1>
            @if (sessao.restaurando()) {
              <p
                class="cash-splash-status"
                role="status"
              >
                Verificando sua sessão…
              </p>
            } @else if (estado.carregando()) {
              <p
                class="cash-splash-status"
                role="status"
              >
                {{
                  sessao.nome()
                    ? 'Preparando suas finanças, ' + sessao.nome() + '…'
                    : 'Carregando seus dados financeiros…'
                }}
              </p>
            } @else {
              <p
                class="cash-splash-erro"
                role="alert"
              >
                {{ estado.mensagem() }}
              </p>
            }
          </div>

          @if (sessao.restaurando() || estado.carregando()) {
            <div
              class="cash-splash-trilha"
              role="progressbar"
              aria-label="Carregando aplicação"
            >
              <span class="cash-splash-barra"></span>
            </div>
            <p class="cash-splash-selo">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <rect
                  x="3"
                  y="11"
                  width="18"
                  height="11"
                  rx="2"
                />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span>Conexão segura · Sincronização em tempo real</span>
            </p>
          } @else {
            <button
              type="button"
              class="cash-splash-acao"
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
