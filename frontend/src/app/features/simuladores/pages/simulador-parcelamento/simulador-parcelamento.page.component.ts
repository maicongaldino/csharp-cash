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
import { simularAvistaVsParcelado } from '../../../../shared/utils/simulacao-parcelamento.util';
import { EdicaoSimuladorDirective } from '../../edicao-simulador.directive';
import { ResumoSimuladorComponent } from '../../components/resumo-simulador.component';
import { AbasSimuladorComponent } from '../../components/abas-simulador.component';
import { CtaCadastroPublicoComponent } from '../../components/cta-cadastro-publico/cta-cadastro-publico.component';
import {
  copiarTextoSeguro,
  formatarMoedaBr,
  formatarPercentualBr,
} from '../../simuladores-ui.util';

interface PresetParcelamento {
  readonly id: 'eletronico' | 'eletrodomestico' | 'viagem';
  readonly rotulo: string;
  readonly detalhe: string;
  readonly valorCompra: number;
  readonly descontoAvista: number;
  readonly parcelas: number;
  readonly rendimentoAnual: number;
}

@Component({
  selector: 'app-simulador-parcelamento-page',
  imports: [
    EdicaoSimuladorDirective,
    ResumoSimuladorComponent,
    AbasSimuladorComponent,
    ReactiveFormsModule,
    InputMoedaComponent,
    CtaCadastroPublicoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './simulador-parcelamento.page.component.html',
  styleUrl: './simulador-parcelamento.page.component.css',
})
export class SimuladorParcelamentoPageComponent {
  private readonly destruido = inject(DestroyRef);

  readonly presets: readonly PresetParcelamento[] = [
    {
      id: 'eletronico',
      rotulo: 'Eletrônico · R$\u00a03.500',
      detalhe: '8% no Pix ou 10x',
      valorCompra: 3_500,
      descontoAvista: 8,
      parcelas: 10,
      rendimentoAnual: 10.5,
    },
    {
      id: 'eletrodomestico',
      rotulo: 'Eletrodoméstico · R$\u00a02.000',
      detalhe: '10% no Pix ou 12x',
      valorCompra: 2_000,
      descontoAvista: 10,
      parcelas: 12,
      rendimentoAnual: 10.5,
    },
    {
      id: 'viagem',
      rotulo: 'Viagem · R$\u00a05.000',
      detalhe: '5% no Pix ou 6x',
      valorCompra: 5_000,
      descontoAvista: 5,
      parcelas: 6,
      rendimentoAnual: 10.5,
    },
  ];

  readonly atalhosDesconto = [3, 5, 10, 15] as const;
  readonly atalhosParcelas = [3, 6, 10, 12] as const;

  readonly presetAtivo = signal<PresetParcelamento['id'] | null>('eletronico');
  readonly mostrarTabela = signal(false);
  readonly feedbackCopia = signal('');

  readonly valorCompraControl = new FormControl<number | null>(3_500);
  readonly valorCompra = signal(3_500);
  readonly descontoAvista = signal(8);
  readonly numeroParcelas = signal(10);
  readonly rendimentoAnual = signal(10.5);

  readonly resultado = computed(() =>
    simularAvistaVsParcelado({
      valorCompra: this.valorCompra(),
      descontoAvistaPercentual: this.descontoAvista(),
      numeroParcelas: this.numeroParcelas(),
      rendimentoAnualPercentual: this.rendimentoAnual(),
    }),
  );

  readonly moeda = formatarMoedaBr;
  readonly percentual = formatarPercentualBr;

  private temporizadorCopia?: ReturnType<typeof setTimeout>;

  constructor() {
    this.valorCompraControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((valor) => {
      this.valorCompra.set(valor != null && Number.isFinite(valor) && valor >= 0 ? valor : 0);
      this.presetAtivo.set(null);
    });
    this.destruido.onDestroy(() => clearTimeout(this.temporizadorCopia));
  }

  aplicarPreset(preset: PresetParcelamento): void {
    this.presetAtivo.set(preset.id);
    this.valorCompra.set(preset.valorCompra);
    this.descontoAvista.set(preset.descontoAvista);
    this.numeroParcelas.set(preset.parcelas);
    this.rendimentoAnual.set(preset.rendimentoAnual);
    this.valorCompraControl.setValue(preset.valorCompra, { emitEvent: false });
  }

  definirDesconto(valor: number): void {
    this.descontoAvista.set(valor);
    this.presetAtivo.set(null);
  }

  atualizarDesconto(evento: Event): void {
    const numero = Number((evento.target as HTMLInputElement).value.replace(',', '.'));
    if (!Number.isFinite(numero) || numero < 0) {
      this.descontoAvista.set(0);
    } else {
      this.descontoAvista.set(Math.min(99, Number(numero.toFixed(1))));
    }
    this.presetAtivo.set(null);
  }

  definirParcelas(valor: number): void {
    this.numeroParcelas.set(valor);
    this.presetAtivo.set(null);
  }

  atualizarParcelas(evento: Event): void {
    const numero = Number((evento.target as HTMLInputElement).value);
    if (!Number.isFinite(numero) || numero < 2) {
      this.numeroParcelas.set(2);
    } else {
      this.numeroParcelas.set(Math.min(48, Math.round(numero)));
    }
    this.presetAtivo.set(null);
  }

  atualizarRendimento(evento: Event): void {
    const numero = Number((evento.target as HTMLInputElement).value.replace(',', '.'));
    if (!Number.isFinite(numero) || numero < 0) {
      this.rendimentoAnual.set(0);
    } else {
      this.rendimentoAnual.set(Math.min(100, Number(numero.toFixed(2))));
    }
    this.presetAtivo.set(null);
  }

  async copiarResultado(): Promise<void> {
    const r = this.resultado();
    const manchete =
      r.veredito === 'avista'
        ? `Pagar à vista compensa mais (economia líquida de ${this.moeda(r.economiaLiquida)})`
        : r.veredito === 'parcelado'
          ? `Parcelar compensa mais (economia líquida de ${this.moeda(r.economiaLiquida)})`
          : 'Empate técnico entre pagar à vista e parcelar';

    const linhas = [
      'À vista vs. Parcelado · C#ASH',
      `Compra: ${this.moeda(r.valorCompra)} | À vista (${this.percentual(r.descontoAvistaPercentual)}): ${this.moeda(r.valorAvista)}`,
      `Parcelado: ${r.numeroParcelas}x de ${this.moeda(r.valorParcela)} (rendimento est.: ${this.moeda(r.rendimentoTotalParcelado)})`,
      `Veredito: ${manchete}`,
      `Ponto de equilíbrio: à vista compensa a partir de ${this.percentual(r.descontoEquilibrioPercentual)} de desconto.`,
      'Compare grátis em csharpcash.com.br/simuladores/avista-ou-parcelado',
    ];

    const ok = await copiarTextoSeguro(linhas.join('\n'));
    this.feedbackCopia.set(ok ? 'Resultado copiado!' : 'Não foi possível copiar automaticamente.');
    clearTimeout(this.temporizadorCopia);
    this.temporizadorCopia = setTimeout(() => this.feedbackCopia.set(''), 3000);
  }
}
