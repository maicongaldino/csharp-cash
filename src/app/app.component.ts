import { TemaService } from './core/services/tema.service';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CopiasSegurancaComponent } from './shared/components/copias-seguranca/copias-seguranca.component';
import { InstalacaoPwaService } from './core/services/instalacao-pwa.service';
import { AtualizacaoPwaService } from './core/services/atualizacao-pwa.service';
import { AppStateService } from './core/services/app-state.service';

@Component({
  selector: 'app-root',
  imports: [RouterModule, CopiasSegurancaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (estado.pronto()) {
      @if (atualizacao.disponivel() || atualizacao.aviso()) {
        <aside class="border-b border-slate-700 bg-slate-800 px-4 py-3" role="status">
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
      <router-outlet />
    } @else {
      <main class="min-h-screen bg-slate-950 text-gray-100 flex items-center justify-center p-6">
        <section class="w-full max-w-md space-y-4 text-center">
          <h1 class="text-2xl font-bold">C#ASH</h1>
          @if (estado.carregando()) {
            <p role="status">Carregando seus dados financeiros...</p>
          } @else {
            <p role="alert">{{ estado.mensagem() }}</p>
            <button
              type="button"
              class="rounded-lg bg-pink-700 px-4 py-2 focus-visible:outline focus-visible:outline-2"
              (click)="estado.inicializar()"
            >
              Tentar novamente
            </button>
            <app-copias-seguranca />
          }
        </section>
      </main>
    }
  `,
})
export class AppComponent {
  readonly estado = inject(AppStateService);
  readonly atualizacao = inject(AtualizacaoPwaService);

  constructor() {
    inject(TemaService);
    inject(InstalacaoPwaService);
    void this.estado.inicializar();
  }
}
