import { TemaService } from './core/services/tema.service';
import { MovimentoService } from './core/services/movimento.service';
import { Component, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { CopiasSegurancaComponent } from './shared/components/copias-seguranca/copias-seguranca.component';
import { InstalacaoPwaService } from './core/services/instalacao-pwa.service';
import { AtualizacaoPwaService } from './core/services/atualizacao-pwa.service';
import { AppStateService } from './core/services/app-state.service';
import { MODO_OPERACAO } from './core/auth/modo-operacao';
import { SessaoService } from './core/auth/sessao.service';

@Component({
  selector: 'app-root',
  imports: [RouterModule, CopiasSegurancaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (modoAutenticado) {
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
    } @else if (estado.pronto()) {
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
              class="rounded-lg bg-pink-700 px-4 py-2 focus-visible:outline-solid focus-visible:outline-2"
              [disabled]="recuperando()"
              (click)="estado.inicializar()"
            >
              Tentar novamente
            </button>
            @if (estado.bancoCorrompido() || recuperando()) {
              <form
                class="cash-panel space-y-4 text-left"
                (submit)="recuperar($event, arquivo, senha)"
              >
                <h2 class="text-lg font-semibold">Recuperar dados de um backup</h2>
                <p class="text-sm text-slate-300">
                  Escolha um arquivo .cashbackup ou .db de até 32 MiB. O banco danificado será
                  preservado neste navegador.
                </p>
                <label class="grid gap-1 text-sm">
                  Arquivo de backup
                  <input
                    #arquivo
                    type="file"
                    accept=".cashbackup,.db"
                    required
                    [disabled]="recuperando()"
                    class="w-full rounded-lg border border-slate-600 p-2"
                  />
                </label>
                <label class="grid gap-1 text-sm">
                  Senha de recuperação do arquivo criptografado
                  <input
                    #senha
                    type="password"
                    autocomplete="current-password"
                    maxlength="1024"
                    [disabled]="recuperando()"
                    class="w-full rounded-lg border border-slate-600 bg-transparent p-3"
                  />
                </label>
                <label class="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    required
                    class="mt-1 h-5 w-5 shrink-0 accent-purple-500"
                    [disabled]="recuperando()"
                  />
                  Confirmo que o backup será usado como banco ativo.
                </label>
                <button
                  type="submit"
                  [disabled]="recuperando()"
                  class="min-h-11 rounded-lg bg-purple-700 px-4 py-2 font-semibold focus-visible:outline-solid focus-visible:outline-2"
                >
                  Recuperar backup
                </button>
                @if (recuperando()) {
                  <p
                    role="status"
                    class="text-sm"
                  >
                    Verificando o backup e recuperando dados…
                  </p>
                }
                @if (erroRecuperacao()) {
                  <p
                    role="alert"
                    class="text-sm text-red-300"
                  >
                    {{ erroRecuperacao() }}
                  </p>
                }
              </form>
            }
            <app-copias-seguranca />
          }
        </section>
      </main>
    }
  `,
})
export class AppComponent {
  readonly modoAutenticado = inject(MODO_OPERACAO) === 'autenticado';
  readonly sessao = inject(SessaoService);
  readonly estado = inject(AppStateService);
  readonly atualizacao = inject(AtualizacaoPwaService);
  private readonly router = inject(Router);
  readonly recuperando = signal(false);
  readonly erroRecuperacao = signal('');

  constructor() {
    inject(TemaService);
    inject(MovimentoService);
    inject(InstalacaoPwaService);

    if (this.modoAutenticado) {
      effect(() => {
        const estadoSessao = this.sessao.estado();
        const url = this.router.url.split('?', 1)[0];
        const emRotaPublica = url === '/entrar' || url === '/recuperar-acesso';
        if (estadoSessao === 'nao_autenticada' && !emRotaPublica) {
          void this.router.navigateByUrl('/entrar');
        }
      });
    } else {
      void this.estado.inicializar();
    }
  }

  async recuperar(
    evento: Event,
    arquivo: HTMLInputElement,
    senha: HTMLInputElement,
  ): Promise<void> {
    evento.preventDefault();
    const selecionado = arquivo.files?.[0];
    if (!selecionado || this.recuperando()) return;
    this.recuperando.set(true);
    this.erroRecuperacao.set('');
    try {
      await this.estado.recuperar(selecionado, senha.value);
    } catch (erro) {
      this.erroRecuperacao.set(
        erro instanceof Error ? erro.message : 'Não foi possível recuperar o banco.',
      );
    } finally {
      senha.value = '';
      this.recuperando.set(false);
    }
  }
}
