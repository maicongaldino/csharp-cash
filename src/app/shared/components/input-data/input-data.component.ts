import {
  Component,
  forwardRef,
  Input,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
  afterNextRender,
  ElementRef,
  Injector,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { obterDataLocalISO, obterAnoMesLocal } from '../../utils/data.util';
import { CampoFormularioComponent } from '../campo-formulario/campo-formulario.component';

@Component({
  selector: 'app-input-data',
  imports: [DialogoAdaptativoComponent],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => InputDataComponent), multi: true },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './input-data.component.css',
  templateUrl: './input-data.component.html',
})
export class InputDataComponent implements ControlValueAccessor {
  private readonly detector = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private readonly calendario = viewChild<ElementRef<HTMLElement>>('calendario');
  @Input() id = '';
  @Input() rotulo = '';
  @Input() descricao: string | null = null;
  readonly campo = inject(CampoFormularioComponent, { optional: true });
  @Input() disabled = false;
  @Input() modo: 'data' | 'mes' = 'data';
  @Input() acoesRapidas = false;
  @Input() opcional = false;
  @Input() placeholder = 'Selecione uma data';
  valor = '';
  aberto = false;
  ano = new Date().getFullYear();
  mes = new Date().getMonth();
  etapa: 'dia' | 'mes' | 'ano' = 'dia';
  inicioAnos = this.ano - 5;
  readonly meses = [
    'Jan',
    'Fev',
    'Mar',
    'Abr',
    'Mai',
    'Jun',
    'Jul',
    'Ago',
    'Set',
    'Out',
    'Nov',
    'Dez',
  ];
  readonly semana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  private aoMudar?: (valor: string | null) => void;
  private aoTocar?: () => void;

  writeValue(valorAtual: string | null): void {
    this.valor = valorAtual ?? '';
    this.sincronizarNavegacao();
    this.detector.markForCheck();
  }
  registerOnChange(fn: (valor: string | null) => void): void {
    this.aoMudar = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.aoTocar = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    if (disabled) this.aberto = false;
    this.detector.markForCheck();
  }
  private sincronizarNavegacao(): void {
    const data = this.dataConfirmada() ?? new Date();
    this.ano = data.getFullYear();
    this.mes = data.getMonth();
    this.etapa = this.modo === 'mes' ? 'mes' : 'dia';
    this.inicioAnos = Math.max(1000, Math.min(9988, this.ano - 5));
  }
  abrir(): void {
    if (this.disabled) return;
    this.sincronizarNavegacao();
    this.aberto = true;
    this.focarOpcao();
  }
  fechar(): void {
    this.aberto = false;
    this.sincronizarNavegacao();
    this.aoTocar?.();
  }
  private confirmar(valor: string | null): void {
    if (this.disabled) return;
    this.valor = valor ?? '';
    this.aoMudar?.(valor);
    this.fechar();
  }
  limpar(): void {
    if (this.opcional) this.confirmar(null);
  }
  definirValorAtual(): void {
    this.confirmar(this.modo === 'mes' ? obterAnoMesLocal() : obterDataLocalISO());
  }
  navegarPeriodo(delta: number): void {
    if (this.disabled || this.modo !== 'mes') return;
    const data = this.dataConfirmada() ?? new Date();
    data.setMonth(data.getMonth() + delta);
    if (data.getFullYear() >= 1000 && data.getFullYear() <= 9999)
      this.confirmar(obterAnoMesLocal(data));
  }
  navegar(delta: number): void {
    if (this.etapa === 'ano') {
      this.inicioAnos = Math.max(1000, Math.min(9988, this.inicioAnos + delta * 12));
    } else if (this.etapa === 'mes') {
      this.ano = Math.max(1000, Math.min(9999, this.ano + delta));
    } else {
      const data = new Date(this.ano, this.mes + delta, 1);
      if (data.getFullYear() >= 1000 && data.getFullYear() <= 9999) {
        this.ano = data.getFullYear();
        this.mes = data.getMonth();
      }
    }
  }
  abrirAnos(): void {
    this.inicioAnos = Math.max(1000, Math.min(9988, this.ano - 5));
    this.etapa = 'ano';
    this.focarOpcao();
  }
  abrirMeses(): void {
    this.etapa = 'mes';
    this.focarOpcao();
  }
  private focarOpcao(): void {
    afterNextRender(
      () => {
        const calendario = this.calendario()?.nativeElement;
        const selecionada =
          calendario?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ??
          calendario?.querySelector<HTMLButtonElement>('button.cash-calendario-hoje');
        const primeira = calendario?.querySelector<HTMLButtonElement>('button[aria-pressed]');
        (selecionada ?? primeira)?.focus();
      },
      { injector: this.injector },
    );
  }
  anos(): number[] {
    return Array.from({ length: 12 }, (_, i) => this.inicioAnos + i);
  }
  selecionarAno(ano: number): void {
    this.ano = ano;
    this.abrirMeses();
  }
  selecionarMes(mes: number): void {
    this.mes = mes;
    if (this.modo === 'mes') this.confirmar(obterAnoMesLocal(new Date(this.ano, mes, 1)));
    else {
      this.etapa = 'dia';
      this.focarOpcao();
    }
  }
  selecionarDia(dia: number): void {
    this.confirmar(obterDataLocalISO(new Date(this.ano, this.mes, dia)));
  }
  selecionado(dia?: number): boolean {
    const data = this.dataConfirmada();
    return (
      !!data &&
      data.getFullYear() === this.ano &&
      data.getMonth() === this.mes &&
      (dia === undefined || data.getDate() === dia)
    );
  }
  hoje(dia: number): boolean {
    return obterDataLocalISO(new Date(this.ano, this.mes, dia)) === obterDataLocalISO();
  }
  diasDoMes(): (number | null)[] {
    const inicio = new Date(this.ano, this.mes, 1).getDay();
    const total = new Date(this.ano, this.mes + 1, 0).getDate();
    return Array.from({ length: Math.ceil((inicio + total) / 7) * 7 }, (_, i) =>
      i < inicio || i >= inicio + total ? null : i - inicio + 1,
    );
  }
  titulo(): string {
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
      new Date(this.ano, this.mes, 1),
    );
  }
  formatado(): string {
    const data = this.dataConfirmada();
    if (!data) return this.placeholder;
    return this.modo === 'mes'
      ? new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(data)
      : new Intl.DateTimeFormat('pt-BR').format(data);
  }
  private dataConfirmada(): Date | null {
    if (
      !(this.modo === 'mes' ? /^\d{4}-(0[1-9]|1[0-2])$/ : /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/).test(
        this.valor,
      )
    )
      return null;
    const [ano, mes, dia = 1] = this.valor.split('-').map(Number);
    const data = new Date(ano, mes - 1, dia);
    return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
      ? data
      : null;
  }
}
