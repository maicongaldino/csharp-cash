import { Injectable, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';

@Injectable({ providedIn: 'root' })
export class AtualizacaoPwaService {
  private readonly atualizacoes = inject(SwUpdate);
  private readonly destroyRef = inject(DestroyRef);
  private readonly _disponivel = signal(false);
  private readonly _aviso = signal('');

  readonly disponivel = this._disponivel.asReadonly();
  readonly aviso = this._aviso.asReadonly();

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
        'Alguns recursos da versão atual estão indisponíveis. Guarde suas alterações e reabra o C#ASH quando estiver conectado.',
      );
    });
  }
}
