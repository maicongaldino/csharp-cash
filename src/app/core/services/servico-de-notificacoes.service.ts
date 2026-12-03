import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ServicoDeInsights } from './servico-de-insights.service';
import { AppStateService } from './app-state.service';
import { reconciliarNotificacoes, type RegistroNotificacao } from './estado-notificacoes';

const CHAVE = 'csharp-cash-notificacoes-v1';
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
export class ServicoDeNotificacoes {
  private readonly estado = inject(AppStateService);
  private readonly fonte = inject(ServicoDeInsights);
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
    const registros = ler<unknown>(CHAVE, []);
    if (Array.isArray(registros)) {
      this.registros.set(
        registros
          .filter(
            (r): r is RegistroNotificacao =>
              !!r &&
              typeof r.chave === 'string' &&
              /^[0-9a-f]{64}$/.test(r.chave) &&
              typeof r.lida === 'boolean' &&
              typeof r.ativa === 'boolean' &&
              CATEGORIAS.includes(r.categoria) &&
              Number.isFinite(r.ultimaOcorrencia),
          )
          .slice(0, 100),
      );
    }
    let geracao = this.estado.geracaoDados();
    effect(() => {
      const atual = this.estado.geracaoDados();
      const ativos = this.fonte.insights();
      const pronto = this.estado.pronto();
      const revisao = ++this.revisao;
      if (atual !== geracao) {
        geracao = atual;
        this.registros.set([]);
        this.chaves.set(new Map());
        salvar(CHAVE, []);
      }
      if (pronto) void this.sincronizar(ativos, revisao);
    });
  }

  private async sincronizar(ativos: ReturnType<ServicoDeInsights['insights']>, revisao: number) {
    try {
      const pares = await Promise.all(
        ativos.map(async (i) => {
          const bytes = new TextEncoder().encode(i.id);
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
      salvar(CHAVE, this.registros());
    } catch {
      // Sem suporte criptográfico, não gravar identificadores financeiros em claro.
    }
  }

  marcarLido(id: string): void {
    const chave = this.chaves().get(id);
    this.registros.update((r) => r.map((i) => (i.chave === chave ? { ...i, lida: true } : i)));
    salvar(CHAVE, this.registros());
  }

  marcarTodosLidos(): void {
    this.registros.update((r) =>
      r.map((i) =>
        i.ativa && !this.desativadas().includes(i.categoria) ? { ...i, lida: true } : i,
      ),
    );
    salvar(CHAVE, this.registros());
  }

  alternarCategoria(categoria: string): void {
    if (!CATEGORIAS.includes(categoria)) return;
    this.desativadas.update((lista) =>
      lista.includes(categoria) ? lista.filter((c) => c !== categoria) : [...lista, categoria],
    );
    salvar(PREFERENCIAS, this.desativadas());
  }
}
