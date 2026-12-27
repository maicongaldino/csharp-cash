import { TemaService } from './core/services/tema.service';
import { MovimentoService } from './core/services/movimento.service';
import { Component, computed, effect, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { InstalacaoPwaService } from './core/services/instalacao-pwa.service';
import { AtualizacaoPwaService } from './core/services/atualizacao-pwa.service';
import { AppStateService } from './core/services/app-state.service';
import { SessaoService } from './core/auth/sessao.service';
import { TelaCarregamentoComponent } from './design-system/components/tela-carregamento/tela-carregamento.component';

@Component({
  selector: 'app-root',
  imports: [RouterModule, TelaCarregamentoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (atualizacao.disponivel() || atualizacao.aviso()) {
      <aside
        class="border-b border-(--borda-superficie) bg-(--superficie-elevada) px-4 py-3"
        role="status"
      >
        <div
          class="cash-container flex flex-wrap items-center justify-between gap-3 text-sm text-(--texto)"
        >
          <div class="min-w-0 space-y-0.5">
            @if (atualizacao.disponivel()) {
              <p class="font-semibold text-(--texto)">Nova versão disponível</p>
              <p class="text-(--texto-secundario)">
                Conclua suas alterações e atualize o C#ASH para carregar as novidades.
              </p>
            }
            @if (atualizacao.aviso()) {
              <p class="text-(--texto-secundario)">{{ atualizacao.aviso() }}</p>
            }
          </div>
          <button
            type="button"
            class="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-(--acao-primaria) px-4 py-2 text-sm font-semibold text-(--texto-acao-primaria) transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70"
            [disabled]="atualizacao.aplicando()"
            (click)="atualizacao.aplicarAtualizacao()"
          >
            {{
              atualizacao.aplicando()
                ? 'Atualizando…'
                : atualizacao.disponivel()
                  ? 'Atualizar agora'
                  : 'Recarregar agora'
            }}
          </button>
        </div>
      </aside>
    }
    @if (sessao.restaurando() || (sessao.autenticada() && !estado.pronto())) {
      <app-tela-carregamento
        [mensagem]="mensagemCarregamento()"
        [erro]="!sessao.restaurando() && !estado.carregando()"
        (tentarNovamente)="estado.inicializar()"
      />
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

  readonly mensagemCarregamento = computed(() => {
    if (this.sessao.restaurando()) {
      return 'Verificando sua sessão…';
    }
    if (!this.estado.carregando()) {
      return this.estado.mensagem();
    }
    const nome = this.sessao.nome();
    return nome ? `Preparando suas finanças, ${nome}…` : 'Carregando seus dados financeiros…';
  });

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
