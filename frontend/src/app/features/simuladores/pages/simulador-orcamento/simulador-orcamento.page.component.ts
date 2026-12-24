import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { InputMoedaComponent } from '../../../../shared/components/input-moeda/input-moeda.component';
import { simularRaioXOrcamento } from '../../../../shared/utils/simulacao-orcamento.util';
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

interface PresetOrcamento {
  readonly id: 'inicio' | 'equilibrado' | 'familiar';
  readonly rotulo: string;
  readonly detalhe: string;
  readonly rendaMensal: number;
  readonly gastosFixos: number;
  readonly metaEconomia: number;
}

@Component({
  selector: 'app-simulador-orcamento-page',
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
  templateUrl: './simulador-orcamento.page.component.html',
  styleUrl: './simulador-orcamento.page.component.css',
})
export class SimuladorOrcamentoPageComponent {
  private readonly destruido = inject(DestroyRef);

  readonly presets: readonly PresetOrcamento[] = [
    {
      id: 'inicio',
      rotulo: 'Início de carreira',
      detalhe: 'R$ 3.500/mês',
      rendaMensal: 3_500,
      gastosFixos: 1_900,
      metaEconomia: 15,
    },
    {
      id: 'equilibrado',
      rotulo: 'Orçamento equilibrado',
      detalhe: 'R$ 6.000/mês',
      rendaMensal: 6_000,
      gastosFixos: 2_700,
      metaEconomia: 20,
    },
    {
      id: 'familiar',
      rotulo: 'Renda familiar',
      detalhe: 'R$ 12.000/mês',
      rendaMensal: 12_000,
      gastosFixos: 5_400,
      metaEconomia: 20,
    },
  ];

  readonly atalhosMeta = [10, 20, 30] as const;

  readonly presetAtivo = signal<PresetOrcamento['id'] | null>('equilibrado');
  readonly mostrarTabela = signal(false);
  readonly feedbackCopia = signal('');

  readonly rendaControl = new FormControl<number | null>(6_000);
  readonly fixosControl = new FormControl<number | null>(2_700);

  readonly rendaMensal = signal(6_000);
  readonly gastosFixos = signal(2_700);
  readonly metaEconomia = signal(20);

  readonly tetoSliderFixos = computed(() =>
    Math.max(1_000, this.rendaMensal(), this.gastosFixos()),
  );

  readonly resultado = computed(() =>
    simularRaioXOrcamento({
      rendaMensal: this.rendaMensal(),
      gastosFixos: this.gastosFixos(),
      metaEconomiaPercentual: this.metaEconomia(),
    }),
  );

  readonly moeda = formatarMoedaBr;
  readonly percentual = formatarPercentualBr;

  private temporizadorCopia?: ReturnType<typeof setTimeout>;

  constructor() {
    this.rendaControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((valor) => {
      this.rendaMensal.set(valor != null && Number.isFinite(valor) && valor >= 0 ? valor : 0);
      this.presetAtivo.set(null);
    });
    this.fixosControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((valor) => {
      this.gastosFixos.set(valor != null && Number.isFinite(valor) && valor >= 0 ? valor : 0);
      this.presetAtivo.set(null);
    });
    this.destruido.onDestroy(() => clearTimeout(this.temporizadorCopia));
  }

  aplicarPreset(preset: PresetOrcamento): void {
    this.presetAtivo.set(preset.id);
    this.rendaMensal.set(preset.rendaMensal);
    this.gastosFixos.set(preset.gastosFixos);
    this.metaEconomia.set(preset.metaEconomia);
    this.rendaControl.setValue(preset.rendaMensal, { emitEvent: false });
    this.fixosControl.setValue(preset.gastosFixos, { emitEvent: false });
  }

  atualizarFixosSlider(evento: Event): void {
    const valor = Number((evento.target as HTMLInputElement).value);
    if (!Number.isFinite(valor) || valor < 0) return;
    this.gastosFixos.set(valor);
    this.fixosControl.setValue(valor, { emitEvent: false });
    this.presetAtivo.set(null);
  }

  definirMeta(valor: number): void {
    this.metaEconomia.set(valor);
    this.presetAtivo.set(null);
  }

  atualizarMeta(evento: Event): void {
    const numero = Number((evento.target as HTMLInputElement).value.replace(',', '.'));
    if (!Number.isFinite(numero) || numero < 0) {
      this.metaEconomia.set(0);
    } else {
      this.metaEconomia.set(Math.min(100, Number(numero.toFixed(1))));
    }
    this.presetAtivo.set(null);
  }

  aplicarAjusteSugerido(): void {
    const reducao = this.resultado().reducaoFixosSugerida;
    if (reducao <= 0) return;
    const novosFixos = Math.max(0, Number((this.gastosFixos() - reducao).toFixed(2)));
    this.gastosFixos.set(novosFixos);
    this.fixosControl.setValue(novosFixos, { emitEvent: false });
    this.presetAtivo.set(null);
  }

  async copiarDiagnostico(): Promise<void> {
    const r = this.resultado();
    const linhas = [
      'Raio-X do Orçamento · C#ASH',
      `Saúde do orçamento: ${r.rotuloSaude}`,
      `Gastos fixos: ${this.percentual(r.percentualFixos)} da renda | Meta de economia: ${this.percentual(r.percentualMeta)}`,
      `Livre por mês: ${this.moeda(r.livreMensal)} | Livre por semana: ${this.moeda(r.livreSemanal)}`,
      `Projeção de economia em 1 ano: ${this.moeda(r.economiaAnual)}`,
      'Faça seu raio-x grátis em csharpcash.com.br/simuladores/orcamento',
    ];

    const ok = await copiarTextoSeguro(linhas.join('\n'));
    this.feedbackCopia.set(
      ok ? 'Diagnóstico copiado!' : 'Não foi possível copiar automaticamente.',
    );
    clearTimeout(this.temporizadorCopia);
    this.temporizadorCopia = setTimeout(() => this.feedbackCopia.set(''), 3000);
  }
}
