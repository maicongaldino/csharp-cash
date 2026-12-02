import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ServicoDeAvisos } from '../../../core/services/servico-de-avisos.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { InputMoedaComponent } from '../../../shared/components/input-moeda/input-moeda.component';
import { ConfigService } from '../../../core/services/config.service';
import { criarFormularioPlanejamento } from '../forms/planejamento.form';

@Component({
  selector: 'app-planejamento-page',
  imports: [CommonModule, ReactiveFormsModule, InputMoedaComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planejamento.page.component.html',
})
export class PlanejamentoPageComponent {
  readonly config = inject(ConfigService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ServicoDeAvisos);
  readonly planejamentoForm = criarFormularioPlanejamento(this.fb, this.config.config());

  constructor() {
    this.planejamentoForm.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => {
      if (this.planejamentoForm.invalid) return;
      void this.config.atualizar(v).catch(() => {
        this.toast.erro('Não foi possível salvar o planejamento.');
      });
    });
  }
}
