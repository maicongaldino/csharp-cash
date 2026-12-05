import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ServicoDeAvisos } from '../../../core/services/servico-de-avisos.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { FixosService } from '../../../core/services/fixos.service';
import { TransacoesService } from '../../../core/services/transacoes.service';
import { CarteiraService } from '../../../core/services/carteira.service';
import { GastoFixo } from '../../../shared/models/gasto-fixo.model';
import { obterAnoMesLocal } from '../../../shared/utils/data.util';
import { CampoFormularioComponent } from '../../../shared/components/campo-formulario/campo-formulario.component';
import { InputMoedaComponent } from '../../../shared/components/input-moeda/input-moeda.component';
import { CategoriaSelectComponent } from '../../../shared/components/categoria-select/categoria-select.component';
import { PagamentoSelectComponent } from '../../../shared/components/pagamento-select/pagamento-select.component';
import { InputDataComponent } from '../../../shared/components/input-data/input-data.component';
import { criarFormularioFixos } from '../forms/fixos.form';
import { SomenteNumerosDirective } from '../../../shared/directives/somente-numeros.directive';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { TipoBotaoEnum, TamanhoBotaoEnum } from '../../../design-system/models/enums.model';

@Component({
  selector: 'app-fixos-page',
  imports: [
    CommonModule,
    DialogoAdaptativoComponent,
    ReactiveFormsModule,
    CampoFormularioComponent,
    InputMoedaComponent,
    CategoriaSelectComponent,
    PagamentoSelectComponent,
    InputDataComponent,
    SomenteNumerosDirective,
    BotaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fixos.page.component.html',
})
export class FixosPageComponent {
  private readonly fixos = inject(FixosService);
  private readonly transacoes = inject(TransacoesService);
  private readonly carteira = inject(CarteiraService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ServicoDeAvisos);
  readonly salvando = signal(false);
  readonly removendo = signal(false);
  readonly lancando = signal(false);

  readonly resumoMensal = computed(() => {
    const fixos = this.fixosComStatus();
    const pagos = fixos.filter((fixo) => fixo.pagoEsteMes).length;
    return { pagos, pendentes: fixos.length - pagos };
  });

  readonly fixoForm = criarFormularioFixos(this.fb);
  readonly editandoId = signal<string | null>(null);
  readonly cadastroAberto = signal(false);

  abrirCadastro(): void {
    this.cadastroAberto.set(true);
  }

  fecharCadastro(): void {
    if (this.salvando()) return;
    if (this.fixoForm.dirty && !window.confirm('Descartar alterações não salvas?')) return;
    this.cancelarEdicaoFixo();
    this.cadastroAberto.set(false);
  }

  readonly anoMesAtual = signal<string>(obterAnoMesLocal());
  readonly filtroForm = this.fb.group({ mes: [obterAnoMesLocal()] });
  readonly TipoBotaoEnum = TipoBotaoEnum;
  readonly TamanhoBotaoEnum = TamanhoBotaoEnum;

  constructor() {
    this.filtroForm
      .get('mes')!
      .valueChanges.pipe(takeUntilDestroyed())
      .subscribe((v) => this.anoMesAtual.set(v ?? obterAnoMesLocal()));
  }

  readonly fixosComStatus = computed(() => {
    const transacoesMes = this.transacoes
      .transacoes()
      .filter((t) => t.data.startsWith(this.anoMesAtual()));
    return this.fixos.comStatus(transacoesMes, this.anoMesAtual());
  });

  async adicionarGastoFixo(event: Event): Promise<void> {
    event.preventDefault();
    if (this.fixoForm.invalid) {
      this.fixoForm.markAllAsTouched();
      return;
    }
    if (this.salvando() || this.removendo() || this.lancando()) return;
    this.salvando.set(true);
    this.fixoForm.disable({ emitEvent: false });
    try {
      const valor = this.fixoForm.getRawValue();
      const idAtual = this.editandoId();
      if (idAtual) {
        await this.fixos.atualizar(idAtual, {
          descricao: (valor.descricao ?? '').trim(),
          valor: Number(valor.valor ?? 0),
          diaVencimento: Number(valor.diaVencimento ?? 1),
          categoria: (valor.categoria ?? 'Outros').trim(),
          metodoPagamento: valor.metodoPagamento ?? 'DINHEIRO',
          vigenteAte: valor.vigenteAte ?? undefined,
        });
        this.editandoId.set(null);
      } else {
        await this.fixos.adicionar({
          descricao: (valor.descricao ?? '').trim(),
          valor: Number(valor.valor ?? 0),
          diaVencimento: Number(valor.diaVencimento ?? 1),
          categoria: (valor.categoria ?? 'Outros').trim(),
          metodoPagamento: valor.metodoPagamento ?? 'DINHEIRO',
          vigenteAte: valor.vigenteAte ?? undefined,
        });
      }
      this.cadastroAberto.set(false);
      this.toast.sucesso(idAtual ? 'Gasto fixo atualizado!' : 'Gasto fixo cadastrado!');
      this.fixoForm.reset({
        descricao: '',
        valor: null,
        diaVencimento: 1,
        categoria: 'Outros',
        metodoPagamento: 'DINHEIRO',
        vigenteAte: null,
      });
    } catch {
      this.toast.erro('Não foi possível salvar. Seus dados continuam no formulário.');
    } finally {
      this.fixoForm.enable({ emitEvent: false });
      this.salvando.set(false);
    }
  }

  async removerGastoFixo(id: string): Promise<void> {
    if (this.removendo() || this.salvando() || this.lancando()) return;
    if (!window.confirm('Excluir este gasto fixo? Os lançamentos já registrados serão mantidos.')) {
      return;
    }
    this.removendo.set(true);
    try {
      await this.fixos.remover(id);
      if (this.editandoId() === id) {
        this.editandoId.set(null);
        this.fixoForm.reset({
          descricao: '',
          valor: null,
          diaVencimento: 1,
          categoria: 'Outros',
          metodoPagamento: 'DINHEIRO',
          vigenteAte: null,
        });
      }
      this.toast.sucesso('Gasto fixo excluído.');
    } catch {
      this.toast.erro('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      this.removendo.set(false);
    }
  }

  async lancarGastoFixoNoHistorico(fixo: GastoFixo): Promise<void> {
    if (this.lancando() || this.salvando() || this.removendo()) return;
    if (!this.fixosComStatus().some((item) => item.id === fixo.id && !item.pagoEsteMes)) return;
    this.lancando.set(true);
    try {
      const [ano, mes] = this.anoMesAtual().split('-').map(Number);
      const ultimoDia = new Date(ano, mes, 0).getDate();
      const dia = String(Math.min(ultimoDia, fixo.diaVencimento)).padStart(2, '0');
      const data = `${this.anoMesAtual()}-${dia}`;
      await this.transacoes.adicionar({
        descricao: fixo.descricao,
        valor: fixo.valor,
        data,
        categoria: fixo.categoria,
        metodoPagamento: fixo.metodoPagamento,
        origemFixoId: fixo.id,
      });
      this.toast.sucesso('Pagamento registrado! O histórico foi atualizado.');
    } catch {
      this.toast.erro('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      this.lancando.set(false);
    }
  }

  cartoes() {
    return this.carteira.cartoes();
  }

  getNomeMetodo(m: string) {
    return this.carteira.getNomeMetodo(m);
  }

  totalFixos() {
    return this.fixos.totalNoMes(this.anoMesAtual());
  }

  iniciarEdicaoFixo(fixo: GastoFixo) {
    if (this.salvando() || this.removendo() || this.lancando()) return;
    this.editandoId.set(fixo.id);
    this.cadastroAberto.set(true);
    this.fixoForm.patchValue({
      descricao: fixo.descricao,
      valor: fixo.valor,
      diaVencimento: fixo.diaVencimento,
      categoria: fixo.categoria,
      metodoPagamento: fixo.metodoPagamento,
      vigenteAte: fixo.vigenteAte ?? null,
    });
  }

  cancelarEdicaoFixo() {
    if (this.salvando() || this.removendo() || this.lancando()) return;
    this.editandoId.set(null);
    this.fixoForm.reset({
      descricao: '',
      valor: null,
      diaVencimento: 1,
      categoria: 'Outros',
      metodoPagamento: 'DINHEIRO',
      vigenteAte: null,
    });
  }
}
