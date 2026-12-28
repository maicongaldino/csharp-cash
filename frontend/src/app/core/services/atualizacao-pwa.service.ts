import { DOCUMENT } from '@angular/common';
import { Injectable, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';

const INTERVALO_MINIMO_VERIFICACAO_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class AtualizacaoPwaService {
  private readonly atualizacoes = inject(SwUpdate);
  private readonly destroyRef = inject(DestroyRef);
  private readonly documento = inject(DOCUMENT);
  private readonly _disponivel = signal(false);
  private readonly _aviso = signal('');
  private readonly _aplicando = signal(false);
  private ultimaVerificacaoMs = 0;

  readonly disponivel = this._disponivel.asReadonly();
  readonly aviso = this._aviso.asReadonly();
  readonly aplicando = this._aplicando.asReadonly();

  constructor() {
    if (!this.atualizacoes.isEnabled) return;

    this.atualizacoes.versionUpdates
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((evento) => {
        if (evento.type === 'VERSION_READY') {
          this._disponivel.set(true);
          this._aviso.set('');
        } else if (evento.type === 'VERSION_INSTALLATION_FAILED') {
          this._aviso.set(
            'Não foi possível preparar a nova versão. Continue usando a versão atual.',
          );
        }
      });

    this.atualizacoes.unrecoverable.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this._aviso.set(
        'Alguns recursos da versão atual estão indisponíveis. Guarde suas alterações e recarregue o C#ASH.',
      );
    });

    const aoFicarVisivel = (): void => {
      if (this.documento.visibilityState === 'visible') {
        void this.verificarAtualizacao();
      }
    };
    const aoReconectar = (): void => {
      void this.verificarAtualizacao();
    };

    this.documento.addEventListener('visibilitychange', aoFicarVisivel);
    this.documento.defaultView?.addEventListener('online', aoReconectar);
    this.destroyRef.onDestroy(() => {
      this.documento.removeEventListener('visibilitychange', aoFicarVisivel);
      this.documento.defaultView?.removeEventListener('online', aoReconectar);
    });
  }

  async verificarAtualizacao(forcar = false): Promise<boolean> {
    if (!this.atualizacoes.isEnabled || this._aplicando()) return false;
    const agora = Date.now();
    if (!forcar && agora - this.ultimaVerificacaoMs < INTERVALO_MINIMO_VERIFICACAO_MS) {
      return false;
    }
    this.ultimaVerificacaoMs = agora;
    try {
      return await this.atualizacoes.checkForUpdate();
    } catch {
      return false;
    }
  }

  async aplicarAtualizacao(): Promise<void> {
    if (this._aplicando()) return;
    this._aplicando.set(true);
    try {
      if (this.atualizacoes.isEnabled) {
        await this.atualizacoes.activateUpdate();
      }
    } catch {
      // Mesmo se o Service Worker falhar na ativação, recarregar busca a versão mais recente.
    } finally {
      this.documento.defaultView?.location.reload();
    }
  }
}
