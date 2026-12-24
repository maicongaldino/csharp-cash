import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { InputMoedaComponent } from '../../../../shared/components/input-moeda/input-moeda.component';
import {
  PontoEvolucaoObjetivo,
  simularObjetivoFinanceiro,
} from '../../../../shared/utils/simulacao-objetivo.util';
import { SugestaoSimuladorComponent } from '../../components/sugestao-simulador.component';
import { EdicaoSimuladorDirective } from '../../edicao-simulador.directive';
import { ResumoSimuladorComponent } from '../../components/resumo-simulador.component';
import { AbasSimuladorComponent } from '../../components/abas-simulador.component';
import { CtaCadastroPublicoComponent } from '../../components/cta-cadastro-publico/cta-cadastro-publico.component';
import {
  copiarTextoSeguro,
  formatarMoedaBr,
  formatarPercentualBr,
} from '../../simuladores-ui.util';

interface PresetObjetivo {
  readonly id: 'reserva' | 'viagem' | 'carro' | 'personalizar';
  readonly rotulo: string;
  readonly detalhe: string;
  readonly valorMeta: number;
  readonly valorGuardado: number;
  readonly aporteMensal: number;
  readonly rendimentoAnual: number;
}

interface BarraGraficoObjetivo {
  readonly mes: number;
  readonly rotulo: string;
  readonly saldo: number;
  readonly alturaPct: number;
  readonly destaque: boolean;
}

@Component({
  selector: 'app-simulador-objetivo-page',
  imports: [
    EdicaoSimuladorDirective,
    ResumoSimuladorComponent,
    SugestaoSimuladorComponent,
    AbasSimuladorComponent,
    ReactiveFormsModule,
    InputMoedaComponent,
    CtaCadastroPublicoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './simulador-objetivo.page.component.html',
  styleUrl: './simulador-objetivo.page.component.css',
})
export class SimuladorObjetivoPageComponent {
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destruido = inject(DestroyRef);

  readonly presets: readonly PresetObjetivo[] = [
    {
      id: 'reserva',
      rotulo: 'Reserva de emergência',
      detalhe: 'R$ 15 mil',
      valorMeta: 15_000,
      valorGuardado: 2_000,
      aporteMensal: 800,
      rendimentoAnual: 10,
    },
    {
      id: 'viagem',
      rotulo: 'Viagem',
      detalhe: 'R$ 8 mil',
      valorMeta: 8_000,
      valorGuardado: 1_000,
      aporteMensal: 600,
      rendimentoAnual: 10,
    },
    {
      id: 'carro',
      rotulo: 'Entrada / Carro',
      detalhe: 'R$ 30 mil',
      valorMeta: 30_000,
      valorGuardado: 5_000,
      aporteMensal: 1_200,
      rendimentoAnual: 10,
    },
    {
      id: 'personalizar',
      rotulo: 'Personalizar',
      detalhe: 'Seus valores',
      valorMeta: 15_000,
      valorGuardado: 0,
      aporteMensal: 500,
      rendimentoAnual: 10,
    },
  ];

  readonly opcoesRendimento = [
    { valor: 0, rotulo: '0%' },
    { valor: 10, rotulo: '10% a.a.' },
    { valor: 12, rotulo: '12% a.a.' },
  ] as const;

  readonly presetAtivo = signal<PresetObjetivo['id']>('reserva');
  readonly mostrarTabela = signal(false);
  readonly feedbackCopia = signal('');

  readonly metaControl = new FormControl<number | null>(15_000);
  readonly guardadoControl = new FormControl<number | null>(2_000);
  readonly aporteControl = new FormControl<number | null>(800);

  readonly valorMeta = signal(15_000);
  readonly valorGuardado = signal(2_000);
  readonly aporteMensal = signal(800);
  readonly rendimentoAnual = signal(10);

  readonly tetoSliderAporte = computed(() => {
    const base = Math.max(5_000, Math.ceil((this.valorMeta() * 0.25) / 500) * 500);
    return Math.max(Math.min(25_000, base), this.aporteMensal());
  });

  readonly resultado = computed(() =>
    simularObjetivoFinanceiro({
      valorMeta: this.valorMeta(),
      valorGuardado: this.valorGuardado(),
      aporteMensal: this.aporteMensal(),
      rendimentoAnualPercentual: this.rendimentoAnual(),
    }),
  );

  readonly barrasGrafico = computed<readonly BarraGraficoObjetivo[]>(() => {
    const evolucao = this.resultado().evolucao;
    if (evolucao.length === 0) return [];
    const pontos = this.amostrarEvolucao(evolucao, 12);
    const maximo = Math.max(this.resultado().valorMeta, ...pontos.map((p) => p.saldoAcumulado), 1);
    return pontos.map((ponto, indice) => ({
      mes: ponto.mes,
      rotulo: ponto.rotuloMes,
      saldo: ponto.saldoAcumulado,
      alturaPct: Math.max(8, Math.round((ponto.saldoAcumulado / maximo) * 100)),
      destaque: indice === pontos.length - 1,
    }));
  });

  readonly linhasTabela = computed<readonly PontoEvolucaoObjetivo[]>(() => {
    const evolucao = this.resultado().evolucao;
    if (evolucao.length <= 24) return evolucao;
    return this.amostrarEvolucao(evolucao, 24);
  });

  readonly tabelaAmostrada = computed(() => this.resultado().evolucao.length > 24);

  readonly moeda = formatarMoedaBr;
  readonly percentual = formatarPercentualBr;

  private temporizadorCopia?: ReturnType<typeof setTimeout>;

  constructor() {
    this.metaControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((valor) => {
      this.valorMeta.set(this.normalizarNumero(valor));
      this.presetAtivo.set('personalizar');
    });
    this.guardadoControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((valor) => {
      this.valorGuardado.set(this.normalizarNumero(valor));
      this.presetAtivo.set('personalizar');
    });
    this.aporteControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((valor) => {
      this.aporteMensal.set(this.normalizarNumero(valor));
      this.presetAtivo.set('personalizar');
    });
    this.destruido.onDestroy(() => clearTimeout(this.temporizadorCopia));
  }

  aplicarPreset(preset: PresetObjetivo): void {
    this.presetAtivo.set(preset.id);
    if (preset.id === 'personalizar') {
      const campo =
        this.elemento.nativeElement.querySelector<HTMLInputElement>('input#sim-obj-meta');
      campo?.focus();
      campo?.select();
      return;
    }
    this.valorMeta.set(preset.valorMeta);
    this.valorGuardado.set(preset.valorGuardado);
    this.aporteMensal.set(preset.aporteMensal);
    this.rendimentoAnual.set(preset.rendimentoAnual);
    this.metaControl.setValue(preset.valorMeta, { emitEvent: false });
    this.guardadoControl.setValue(preset.valorGuardado, { emitEvent: false });
    this.aporteControl.setValue(preset.aporteMensal, { emitEvent: false });
  }

  atualizarAporteSlider(evento: Event): void {
    const valor = Number((evento.target as HTMLInputElement).value);
    if (!Number.isFinite(valor)) return;
    this.aporteMensal.set(valor);
    this.aporteControl.setValue(valor, { emitEvent: false });
    this.presetAtivo.set('personalizar');
  }

  definirRendimento(taxa: number): void {
    this.rendimentoAnual.set(taxa);
  }

  atualizarRendimentoInput(evento: Event): void {
    const bruto = (evento.target as HTMLInputElement).value.replace(',', '.');
    const numero = Number(bruto);
    if (!Number.isFinite(numero) || numero < 0) {
      this.rendimentoAnual.set(0);
      return;
    }
    this.rendimentoAnual.set(Math.min(100, Number(numero.toFixed(2))));
  }

  aplicarAceleracao(): void {
    const insight = this.resultado().aceleracao;
    if (!insight) return;
    this.aporteMensal.set(insight.novoAporteMensal);
    this.aporteControl.setValue(insight.novoAporteMensal, { emitEvent: false });
    this.presetAtivo.set('personalizar');
  }

  async copiarResumo(): Promise<void> {
    const r = this.resultado();
    const linhas = [
      'Simulação de Objetivo · C#ASH',
      `Meta: ${this.moeda(r.valorMeta)} | Já guardado: ${this.moeda(r.valorGuardado)}`,
      `Aporte mensal: ${this.moeda(r.aporteMensal)} | Rendimento: ${this.percentual(r.rendimentoAnualPercentual)} a.a.`,
      r.mesAnoConquista
        ? `Prazo estimado: ${r.prazoFormatado} (${r.mesAnoConquista})`
        : `Resultado: ${r.prazoFormatado}`,
    ];
    if (r.totalRendimentos > 0) {
      linhas.push(`Rendimento estimado no período: ${this.moeda(r.totalRendimentos)}`);
    }
    linhas.push('Simule grátis em csharpcash.com.br/simuladores/objetivo');

    const ok = await copiarTextoSeguro(linhas.join('\n'));
    this.feedbackCopia.set(ok ? 'Resumo copiado!' : 'Não foi possível copiar automaticamente.');
    clearTimeout(this.temporizadorCopia);
    this.temporizadorCopia = setTimeout(() => this.feedbackCopia.set(''), 3000);
  }

  private amostrarEvolucao(
    evolucao: readonly PontoEvolucaoObjetivo[],
    maximo: number,
  ): PontoEvolucaoObjetivo[] {
    if (evolucao.length <= maximo) return [...evolucao];
    const resultado: PontoEvolucaoObjetivo[] = [];
    const passo = (evolucao.length - 1) / (maximo - 1);
    for (let i = 0; i < maximo; i++) {
      const indice = i === maximo - 1 ? evolucao.length - 1 : Math.round(i * passo);
      resultado.push(evolucao[indice]);
    }
    return resultado;
  }

  private normalizarNumero(valor: number | null): number {
    if (valor == null || !Number.isFinite(valor) || valor < 0) return 0;
    return valor;
  }
}
