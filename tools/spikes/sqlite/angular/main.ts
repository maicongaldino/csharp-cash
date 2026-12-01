import 'zone.js';
import { Component, signal, OnDestroy } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

interface ResultadoWorker {
  ok: boolean;
  valor?: { valor?: { sqlite?: string; crossOriginIsolated?: boolean }; sqlite?: number; dexie?: number };
  erro?: string;
}

@Component({
  selector: 'app-spike',
  standalone: true,
  template: '<pre id="resultado">{{ resultado() }}</pre>',
})
class SpikeComponent implements OnDestroy {
  readonly resultado = signal('PENDENTE');
  private readonly worker = new Worker(new URL('assets/spike/worker.mjs', document.baseURI), { type: 'module' });

  constructor() {
    this.worker.onerror = () => this.resultado.set('ANGULAR_ERRO: worker');
    this.worker.onmessage = ({ data }: MessageEvent<ResultadoWorker>) => {
      if (!data.ok) {
        this.resultado.set('ANGULAR_ERRO: ' + data.erro);
        return;
      }
      const valor = data.valor?.valor;
      if (valor?.sqlite) {
        if (valor.crossOriginIsolated !== false) {
          this.resultado.set('ANGULAR_ERRO: isolamento inesperado');
          return;
        }
        this.worker.postMessage('contagem');
      } else if (data.valor?.sqlite === 10001 && data.valor?.dexie === 10001) {
        this.resultado.set('ANGULAR_OK ' + JSON.stringify(data.valor));
      } else {
        this.resultado.set('ANGULAR_ERRO: persistência divergente');
      }
    };
    this.worker.postMessage('init');
  }

  ngOnDestroy(): void {
    this.worker.terminate();
  }
}

bootstrapApplication(SpikeComponent).catch((erro: unknown) => {
  document.body.textContent = 'ANGULAR_ERRO: ' + String(erro);
});
