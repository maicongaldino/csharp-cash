import { Injectable, computed, inject, signal, OnDestroy, NgZone } from '@angular/core';
import { AppStateService } from './app-state.service';
import { calcularInsights } from './insights-financeiros';

@Injectable({ providedIn: 'root' })
export class ServicoDeInsights implements OnDestroy {
  private readonly zona = inject(NgZone);
  private readonly estado = inject(AppStateService);
  private readonly hoje = signal(new Date());
  private readonly atualizar = () => this.hoje.set(new Date());
  private timer?: ReturnType<typeof setTimeout>;
  readonly insights = computed(() =>
    this.estado.pronto() ? calcularInsights(this.estado.dados(), this.hoje()) : [],
  );

  constructor() {
    document.addEventListener('visibilitychange', this.atualizar);
    this.agendarVirada();
  }

  private agendarVirada(): void {
    const agora = new Date();
    const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1);
    this.timer = this.zona.runOutsideAngular(() =>
      setTimeout(
        () => {
          this.zona.run(this.atualizar);
          this.agendarVirada();
        },
        Math.max(1000, amanha.getTime() - agora.getTime()),
      ),
    );
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.atualizar);
    if (this.timer !== undefined) clearTimeout(this.timer);
  }
}
