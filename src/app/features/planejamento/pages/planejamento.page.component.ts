import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ServicoDeAvisos } from '../../../core/services/servico-de-avisos.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { InputMoedaComponent } from '../../../shared/components/input-moeda/input-moeda.component';
import { ConfigService } from '../../../core/services/config.service';
import {
  calcularPercentualMonetario,
  somarValores,
} from '../../../core/repositories/conversao-monetaria';
import { criarFormularioPlanejamento } from '../forms/planejamento.form';

import { PrivacidadeService } from '../../../core/services/privacidade.service';

@Component({
  selector: 'app-planejamento-page',
  imports: [CabecalhoPaginaComponent, CommonModule, ReactiveFormsModule, InputMoedaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planejamento.page.component.html',
})
export class PlanejamentoPageComponent {
  readonly privacidade = inject(PrivacidadeService);
  readonly config = inject(ConfigService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ServicoDeAvisos);
  readonly planejamentoForm = criarFormularioPlanejamento(this.fb, this.config.config());

  readonly edicaoAberta = signal(false);
  readonly estadoGravacao = signal<'pronto' | 'salvo' | 'salvando' | 'invalido' | 'erro'>('pronto');
  private revisao = 0;
  readonly metaMensal = computed(() => {
    const atual = this.config.config();
    return calcularPercentualMonetario(atual.rendaMensal, atual.metaEconomiaPorcentagem);
  });
  readonly valorRestante = computed(() => {
    const atual = this.config.config();
    return Math.max(0, somarValores([atual.objetivoFinanceiro, -atual.dinheiroGuardadoAtual]));
  });
  readonly progresso = computed(() => {
    const atual = this.config.config();
    return atual.objetivoFinanceiro > 0
      ? Math.min(100, (atual.dinheiroGuardadoAtual / atual.objetivoFinanceiro) * 100)
      : 0;
  });

  constructor() {
    this.planejamentoForm.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => {
      const revisao = ++this.revisao;
      if (this.planejamentoForm.invalid) {
        this.estadoGravacao.set('invalido');
        return;
      }
      this.estadoGravacao.set('salvando');
      void this.config
        .atualizar(v)
        .then(() => {
          if (revisao === this.revisao) this.estadoGravacao.set('salvo');
        })
        .catch(() => {
          if (revisao !== this.revisao) return;
          this.estadoGravacao.set('erro');
          this.toast.erro('Não foi possível salvar o planejamento.');
        });
    });
  }
}
