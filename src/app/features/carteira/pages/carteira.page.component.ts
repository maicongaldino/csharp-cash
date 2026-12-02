import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ServicoDeAvisos } from '../../../core/services/servico-de-avisos.service';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { CarteiraService } from '../../../core/services/carteira.service';
import { CampoFormularioComponent } from '../../../shared/components/campo-formulario/campo-formulario.component';
import { InputMoedaComponent } from '../../../shared/components/input-moeda/input-moeda.component';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { TipoBotaoEnum, TamanhoBotaoEnum } from '../../../design-system/models/enums.model';
import { somarValores } from '../../../core/repositories/conversao-monetaria';
import { criarFormularioCartao } from '../forms/carteira.form';

@Component({
  selector: 'app-carteira-page',
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    CampoFormularioComponent,
    InputMoedaComponent,
    BotaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './carteira.page.component.html',
})
export class CarteiraPageComponent {
  private readonly carteira = inject(CarteiraService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ServicoDeAvisos);
  readonly salvando = signal(false);
  readonly removendo = signal(false);

  readonly mostrarFormCartao = signal(false);
  readonly cartaoForm = criarFormularioCartao(this.fb);
  readonly TipoBotaoEnum = TipoBotaoEnum;
  readonly TamanhoBotaoEnum = TamanhoBotaoEnum;
  readonly editandoId = signal<string | null>(null);

  readonly limiteTotal = computed(() =>
    somarValores(this.carteira.cartoes().map((cartao) => cartao.limite ?? 0)),
  );

  abrirNovoCartao(): void {
    if (this.salvando() || this.removendo()) return;
    this.editandoId.set(null);
    this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
    this.mostrarFormCartao.set(true);
  }

  cartoes() {
    return this.carteira.cartoes();
  }

  async salvarCartao(): Promise<void> {
    if (this.cartaoForm.invalid) {
      this.cartaoForm.markAllAsTouched();
      return;
    }
    if (this.salvando() || this.removendo()) return;
    this.salvando.set(true);
    this.cartaoForm.disable({ emitEvent: false });
    try {
      const valor = this.cartaoForm.getRawValue();
      const idAtual = this.editandoId();
      if (idAtual) {
        await this.carteira.atualizar(idAtual, {
          nome: (valor.nome ?? '').trim(),
          limite: valor.limite == null ? undefined : Number(valor.limite),
          cor: valor.cor ?? '#a855f7',
        });
        this.editandoId.set(null);
      } else {
        await this.carteira.adicionar({
          nome: (valor.nome ?? '').trim(),
          limite: valor.limite == null ? undefined : Number(valor.limite),
          cor: valor.cor ?? '#a855f7',
        });
      }
      this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
      this.mostrarFormCartao.set(false);
      this.toast.sucesso('Cartão salvo.');
    } catch {
      this.toast.erro('Não foi possível salvar. Tente novamente.');
    } finally {
      this.cartaoForm.enable({ emitEvent: false });
      this.salvando.set(false);
    }
  }

  async removerCartao(id: string): Promise<void> {
    if (this.removendo() || this.salvando()) return;
    if (!window.confirm('Excluir este cartão? Confirme somente se não precisar mais dele.')) {
      return;
    }
    this.removendo.set(true);
    try {
      await this.carteira.remover(id);
      if (this.editandoId() === id) {
        this.editandoId.set(null);
        this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
        this.mostrarFormCartao.set(false);
      }
      this.toast.sucesso('Cartão excluído.');
    } catch {
      this.toast.erro('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      this.removendo.set(false);
    }
  }

  iniciarEdicaoCartao(cartao: { id: string; nome: string; limite?: number; cor: string }) {
    if (this.salvando() || this.removendo()) return;
    this.editandoId.set(cartao.id);
    this.mostrarFormCartao.set(true);
    this.cartaoForm.patchValue({
      nome: cartao.nome,
      limite: cartao.limite ?? null,
      cor: cartao.cor,
    });
  }

  cancelarEdicaoCartao() {
    if (this.salvando() || this.removendo()) return;
    this.editandoId.set(null);
    this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
    this.mostrarFormCartao.set(false);
  }
}
