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
