import { ValorPrivadoComponent } from '../../../shared/components/valor-privado/valor-privado.component';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import {
  Component,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  HostListener,
  OnDestroy,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AvisosService } from '../../../core/services/avisos.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { InputMoedaComponent } from '../../../shared/components/input-moeda/input-moeda.component';
import { ConfigService } from '../../../core/services/config.service';
import {
  calcularProjecaoObjetivo,
  marcosCruzados,
} from '../../../shared/utils/objetivo-financeiro.util';
import { SimuladorObjetivoComponent } from '../components/simulador-objetivo/simulador-objetivo.component';
import { criarFormularioPlanejamento } from '../forms/planejamento.form';
import type { ConfigUsuario } from '../../../shared/models/config-usuario.model';
import { criarProtecaoSaida } from '../../../core/utils/protecao-saida.util';
import { AppStateService } from '../../../core/services/app-state.service';

import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { PrivacidadeService } from '../../../shared/privacidade/privacidade.service';

@Component({
  selector: 'app-planejamento-page',
  imports: [
    ValorPrivadoComponent,
    DialogoConfirmacaoComponent,
    DialogoAdaptativoComponent,
    CabecalhoPaginaComponent,
    CommonModule,
    ReactiveFormsModule,
    InputMoedaComponent,
    SimuladorObjetivoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './planejamento.page.component.html',
  styleUrl: './planejamento.page.component.css',
})
export class PlanejamentoPageComponent implements OnDestroy {
  private readonly confirmacao = viewChild.required(DialogoConfirmacaoComponent);
  readonly privacidade = inject(PrivacidadeService);
  readonly config = inject(ConfigService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(AvisosService);
  readonly planejamentoForm = criarFormularioPlanejamento(this.fb, this.config.config());
  private ultimoConfirmado = this.config.config();
  private readonly celebrados = new Set<number>();
  readonly marco = signal<number | null>(null);

  readonly edicaoAberta = signal(false);
  readonly simulacaoAberta = signal(false);
  readonly simulacaoSolicitada = signal(false);
  readonly fechandoEdicao = signal(false);
  readonly estadoGravacao = signal<
    'pronto' | 'pendente' | 'salvo' | 'salvando' | 'invalido' | 'erro'
  >('pronto');
  private readonly estado = inject(AppStateService);
  private readonly geracao = this.estado.geracaoDados();
  private readonly protecao = criarProtecaoSaida();
  private revisao = 0;
  private temporizador?: ReturnType<typeof setTimeout>;
  private pendente?: ConfigUsuario;
  private gravacao?: Promise<boolean>;
  private destruido = false;
  readonly projecao = computed(() => {
    const atual = this.config.config();
    return calcularProjecaoObjetivo(
      atual.rendaMensal,
      atual.objetivoFinanceiro,
      atual.dinheiroGuardadoAtual,
      atual.metaEconomiaPorcentagem,
    );
  });
  readonly metaMensal = computed(() => this.projecao().aporteMensal);
  readonly valorRestante = computed(() => this.projecao().restante);
  readonly progresso = computed(() => this.projecao().progresso);
  readonly podeAplicarSimulacao = computed(
    () =>
      this.estado.geracaoDados() === this.geracao &&
      !this.edicaoAberta() &&
      (this.estadoGravacao() === 'pronto' || this.estadoGravacao() === 'salvo'),
  );

  abrirSimulacao(): void {
    if (this.edicaoAberta() || this.estadoGravacao() === 'salvando') return;
    this.simulacaoSolicitada.set(false);
    this.simulacaoAberta.set(true);
  }

  aplicarSimulacao(percentual: number): void {
    if (!this.simulacaoAberta() || !this.podeAplicarSimulacao()) {
      return;
    }
    this.simulacaoSolicitada.set(true);
    this.planejamentoForm.controls.metaEconomiaPorcentagem.setValue(percentual);
    void this.gravarPendente();
  }

  constructor() {
    this.planejamentoForm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      ++this.revisao;
      this.cancelarTemporizador();
      this.pendente = undefined;
      if (this.planejamentoForm.invalid) {
        this.alterarEstado('invalido');
        return;
      }
      this.pendente = this.planejamentoForm.getRawValue();
      this.alterarEstado('pendente');
      this.temporizador = setTimeout(() => void this.gravarPendente(), 350);
    });
  }

  async fecharEdicao(): Promise<void> {
    if (this.fechandoEdicao() || this.estadoGravacao() === 'salvando') return;
    this.fechandoEdicao.set(true);
    try {
      if (!(await this.podeSair()) || this.destruido) return;
      const salvou = this.estadoGravacao() === 'salvo';
      this.planejamentoForm.reset(this.config.config(), { emitEvent: false });
      if (this.estadoGravacao() === 'invalido' || this.estadoGravacao() === 'erro') {
        this.alterarEstado('pronto');
      }
      this.edicaoAberta.set(false);
      if (salvou) this.toast.sucesso('Seu planejamento foi atualizado.');
    } finally {
      this.fechandoEdicao.set(false);
    }
  }

  tentarNovamente(): void {
    if (this.planejamentoForm.invalid || this.estadoGravacao() !== 'erro') return;
    ++this.revisao;
    this.pendente = this.planejamentoForm.getRawValue();
    void this.gravarPendente();
  }

  @HostListener('document:visibilitychange')
  aoAlterarVisibilidade(): void {
    if (document.visibilityState === 'hidden') void this.gravarPendente();
  }

  /** A navegação aguarda a gravação válida; descartar falhas exige escolha explícita. */
  async podeSair(): Promise<boolean> {
    let revisao: number;
    let salvo: boolean;
    do {
      revisao = this.revisao;
      salvo = await this.gravarPendente();
    } while (revisao !== this.revisao);
    if (salvo || this.estado.geracaoDados() !== this.geracao) return true;
    return this.confirmacao().pedirDescarte(
      'Há alterações no planejamento que não foram salvas. Sair e descartar essas alterações?',
    );
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.cancelarTemporizador();
    this.pendente = undefined;
    this.protecao.destruir();
  }

  private reconhecerMarcoConfirmado(): void {
    const anterior = this.ultimoConfirmado;
    const atual = this.config.config();
    this.ultimoConfirmado = atual;
    if (
      anterior.nomeObjetivoFinanceiro !== atual.nomeObjetivoFinanceiro ||
      anterior.objetivoFinanceiro !== atual.objetivoFinanceiro
    ) {
      this.celebrados.clear();
      this.marco.set(null);
      return;
    }
    if (atual.dinheiroGuardadoAtual < anterior.dinheiroGuardadoAtual) this.marco.set(null);
    const novos = marcosCruzados(anterior, atual).filter((marco) => !this.celebrados.has(marco));
    for (const marco of novos) this.celebrados.add(marco);
    const maior = novos.at(-1);
    if (maior !== undefined && !this.privacidade.valoresOcultos()) this.marco.set(maior);
  }

  private cancelarTemporizador(): void {
    if (this.temporizador !== undefined) clearTimeout(this.temporizador);
    this.temporizador = undefined;
  }

  private alterarEstado(estado: ReturnType<typeof this.estadoGravacao>): void {
    if (this.destruido) return;
    this.estadoGravacao.set(estado);
    this.protecao.atualizar(estado !== 'pronto' && estado !== 'salvo');
  }

  private gravarPendente(): Promise<boolean> {
    this.cancelarTemporizador();
    if (this.destruido || this.estado.geracaoDados() !== this.geracao) {
      this.pendente = undefined;
      return Promise.resolve(true);
    }
    if (this.planejamentoForm.invalid) {
      return (this.gravacao ?? Promise.resolve(true)).then(() => false);
    }
    const valor = this.pendente;
    if (!valor) {
      if (this.estadoGravacao() === 'erro') return Promise.resolve(false);
      return this.gravacao ?? Promise.resolve(true);
    }
    this.pendente = undefined;
    const revisao = this.revisao;
    this.alterarEstado('salvando');
    const gravacao = this.config
      .atualizar(valor)
      .then(() => {
        if (!this.destruido && this.estado.geracaoDados() === this.geracao) {
          this.reconhecerMarcoConfirmado();
          if (revisao === this.revisao) {
            this.alterarEstado('salvo');
            if (!this.edicaoAberta()) {
              this.toast.sucesso('Seu planejamento foi atualizado.');
            }
          }
        }
        return true;
      })
      .catch(() => {
        if (!this.destruido && revisao === this.revisao) {
          this.alterarEstado('erro');
          this.toast.erro(
            'Não foi possível salvar o planejamento. Suas alterações continuam aqui.',
          );
        }
        return false;
      });
    this.gravacao = gravacao;
    return gravacao;
  }
}
