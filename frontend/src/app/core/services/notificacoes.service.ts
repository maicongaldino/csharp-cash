import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { InsightsService } from './insights.service';
import { AppStateService } from './app-state.service';
import { reconciliarNotificacoes, type RegistroNotificacao } from './estado-notificacoes';

const PREFERENCIAS = 'csharp-cash-notificacoes-preferencias-v1';
const CATEGORIAS = ['fixos', 'planejamento', 'transacoes'];

function ler<T>(chave: string, padrao: T): T {
  try {
    return (JSON.parse(localStorage.getItem(chave) ?? 'null') as T | null) ?? padrao;
  } catch {
    return padrao;
  }
}

function salvar(chave: string, valor: unknown): void {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // A central permanece funcional durante a sessão.
  }
}

@Injectable({ providedIn: 'root' })
export class NotificacoesService {
  private readonly estado = inject(AppStateService);
  private readonly fonte = inject(InsightsService);
  private readonly registros = signal<RegistroNotificacao[]>([]);
  private readonly chaves = signal<ReadonlyMap<string, string>>(new Map());
  private readonly desativadas = signal<string[]>([]);
  readonly preferencias = this.desativadas.asReadonly();
  readonly ativos = computed(() =>
    this.fonte.insights().filter((i) => !this.desativadas().includes(i.rota)),
  );
  readonly lidos = computed(
    () =>
      new Set(
        this.ativos()
          .filter((i) =>
            this.registros().some((r) => r.chave === this.chaves().get(i.id) && r.lida && r.ativa),
          )
          .map((i) => i.id),
      ),
  );
  readonly historico = computed(() =>
    this.registros().filter((r) => !r.ativa && !this.desativadas().includes(r.categoria)),
  );
  private revisao = 0;

  constructor() {
    const preferencias = ler<unknown>(PREFERENCIAS, []);
    if (Array.isArray(preferencias)) {
      this.desativadas.set(preferencias.filter((p) => CATEGORIAS.includes(p)));
    }
    let geracao = this.estado.geracaoDados();
    let objetivoAnterior: { valor: number; nome: string } | undefined;
    effect(() => {
      const atual = this.estado.geracaoDados();
      const ativos = this.fonte.insights();
      const pronto = this.estado.pronto();
      const revisao = ++this.revisao;
      if (atual !== geracao) {
        geracao = atual;
        objetivoAnterior = undefined;
        this.registros.set([]);
        this.chaves.set(new Map());
      }
      if (pronto) {
        const config = this.estado.dados().config;
        const objetivo = { valor: config.objetivoFinanceiro, nome: config.nomeObjetivoFinanceiro };
        if (
          objetivoAnterior !== undefined &&
          (objetivo.valor !== objetivoAnterior.valor || objetivo.nome !== objetivoAnterior.nome)
        ) {
          this.registros.update((registros) =>
            registros.filter((r) => r.categoria !== 'planejamento'),
          );
        }
        objetivoAnterior = objetivo;
        void this.sincronizar(ativos, revisao);
      }
    });
  }

  private async sincronizar(ativos: ReturnType<InsightsService['insights']>, revisao: number) {
    try {
      const pares = await Promise.all(
        ativos.map(async (i) => {
          const identificador = i.rota === 'planejamento' ? i.id.split(':', 1)[0] : i.id;
          const bytes = new TextEncoder().encode(identificador);
          const hash = await crypto.subtle.digest('SHA-256', bytes);
          const chave = Array.from(new Uint8Array(hash), (b) =>
            b.toString(16).padStart(2, '0'),
          ).join('');
          return { id: i.id, chave, categoria: i.rota };
        }),
      );
      if (revisao !== this.revisao) return;
      this.chaves.set(new Map(pares.map((p) => [p.id, p.chave])));
      this.registros.update((r) => reconciliarNotificacoes(r, pares, Date.now()));
    } catch {
      // Sem suporte criptográfico, não gravar identificadores financeiros em claro.
    }
  }

  marcarLido(id: string): void {
    const chave = this.chaves().get(id);
    this.registros.update((r) => r.map((i) => (i.chave === chave ? { ...i, lida: true } : i)));
  }

  marcarTodosLidos(): void {
    this.registros.update((r) =>
      r.map((i) =>
        i.ativa && !this.desativadas().includes(i.categoria) ? { ...i, lida: true } : i,
      ),
    );
  }

  alternarCategoria(categoria: string): void {
    if (!CATEGORIAS.includes(categoria)) return;
    this.desativadas.update((lista) =>
      lista.includes(categoria) ? lista.filter((c) => c !== categoria) : [...lista, categoria],
    );
    salvar(PREFERENCIAS, this.desativadas());
  }
}
