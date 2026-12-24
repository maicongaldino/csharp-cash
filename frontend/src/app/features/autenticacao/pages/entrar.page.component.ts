import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  DestroyRef,
  ElementRef,
  afterNextRender,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ContaService, requisitosSenha, senhaValida } from './conta';
import { ErroHttpApi } from '../../../core/http/cliente-http';
import { CampoSenhaComponent } from '../../../design-system/components/campo-senha/campo-senha.component';
import { SessaoService } from '../../../core/auth/sessao.service';
import { TemaService } from '../../../core/services/tema.service';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { PainelComponent } from '../../../design-system/components/painel/painel.component';
import { CampoFormularioComponent } from '../../../shared/components/campo-formulario/campo-formulario.component';

const SUBTITULO_CADASTRO_ORIGEM: Readonly<Record<string, string>> = {
  'simulador-objetivo':
    'Crie sua conta gratuita para salvar sua meta e acompanhar seus aportes reais.',
  'simulador-parcelamento':
    'Crie sua conta gratuita para controlar parcelas, faturas e limites de cartão.',
  'simulador-orcamento':
    'Crie sua conta gratuita para organizar seus gastos fixos e acompanhar seu saldo livre.',
};

@Component({
  selector: 'app-entrar-page',
  imports: [
    ReactiveFormsModule,
    CampoSenhaComponent,
    RouterLink,
    PainelComponent,
    BotaoComponent,
    CampoFormularioComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './entrar.page.component.css',
  templateUrl: './entrar.page.component.html',
})
export class EntrarPageComponent {
  readonly sessao = inject(SessaoService);
  readonly tema = inject(TemaService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly parametros = toSignal(inject(ActivatedRoute).queryParamMap);

  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly enviando = signal(false);
  readonly verificando = signal(false);
  readonly erroFormulario = signal('');

  readonly motivoIndisponivel = computed(() => this.parametros()?.get('motivo') === 'indisponivel');
  readonly contaExcluida = computed(() => this.parametros()?.get('contaExcluida') === '1');
  readonly mensagemErro = computed(
    () => this.erroFormulario() || (this.login ? this.sessao.erro() : ''),
  );

  private readonly conta = inject(ContaService);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destruido = inject(DestroyRef);
  private readonly fluxo: unknown = inject(ActivatedRoute).snapshot.data['fluxo'];
  readonly cadastro = this.fluxo === 'cadastro';
  readonly login = !this.fluxo;
  readonly etapa = signal<'inicio' | 'codigo' | 'fim'>('inicio');
  readonly codigo = computed(() => this.etapa() === 'codigo');
  readonly novaSenha = computed(
    () => !this.login && this.etapa() !== 'fim' && this.cadastro !== this.codigo(),
  );
  readonly segundos = signal(0);
  readonly aviso = signal('');
  readonly titulo = computed(() => {
    if (this.login) return 'Entre na sua conta';
    if (this.etapa() === 'fim') return this.cadastro ? 'Conta confirmada' : 'Senha redefinida';
    if (this.codigo()) return this.cadastro ? 'Confirme seu e-mail' : 'Crie uma nova senha';
    return this.cadastro ? 'Crie sua conta' : 'Recupere seu acesso';
  });
  readonly subtitulo = computed(() => {
    if (this.login) return 'Acesse suas finanças sincronizadas com segurança.';
    if (this.etapa() === 'fim') {
      return this.cadastro
        ? 'Tudo pronto para começar a organizar suas finanças.'
        : 'Sua nova senha já está ativa.';
    }
    if (this.codigo()) {
      return this.cadastro
        ? 'Digite o código enviado para o seu e-mail.'
        : 'Informe o código recebido por e-mail e defina sua nova senha.';
    }
    const origem = this.parametros()?.get('origem') ?? '';
    return this.cadastro
      ? (SUBTITULO_CADASTRO_ORIGEM[origem] ?? 'Comece a acompanhar seus gastos, cartões e metas.')
      : 'Informe seu e-mail para receber um código de redefinição.';
  });
  readonly temaClaro = computed(() => this.tema.tema() === 'claro');
  readonly acao = computed(() =>
    this.login
      ? 'Entrar'
      : this.codigo()
        ? this.cadastro
          ? 'Confirmar e-mail'
          : 'Redefinir senha'
        : this.cadastro
          ? 'Criar conta'
          : 'Enviar código',
  );
  readonly formulario = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    senha: ['', [Validators.required]],
    confirmacao: ['', [Validators.required]],
    codigo: ['', [Validators.required, Validators.pattern(/^[0-9]{6,10}$/)]],
  });
  readonly campos = this.formulario.controls;
  readonly senhaAtual = toSignal(this.campos.senha.valueChanges, { initialValue: '' });
  readonly confirmacaoAtual = toSignal(this.campos.confirmacao.valueChanges, { initialValue: '' });
  readonly requisitos = computed(() => requisitosSenha(this.senhaAtual()));
  readonly progressoSenha = computed(() =>
    Math.min(100, Math.round((this.requisitos().caracteres / 15) * 100)),
  );
  readonly senhaExcedeLimite = computed(
    () => this.requisitos().caracteres > 0 && !this.requisitos().bytes,
  );
  readonly senhasCoincidem = computed(
    () =>
      this.senhaAtual().length > 0 &&
      this.confirmacaoAtual().length > 0 &&
      this.senhaAtual() === this.confirmacaoAtual(),
  );
  readonly senhasDivergem = computed(
    () => this.confirmacaoAtual().length > 0 && this.senhaAtual() !== this.confirmacaoAtual(),
  );
  private timer?: ReturnType<typeof setInterval>;

  alternarTema(): void {
    this.tema.alterar(this.temaClaro() ? 'escuro' : 'claro');
  }

  constructor() {
    const { senha, confirmacao } = this.campos;
    confirmacao.addValidators(() =>
      !confirmacao.value || confirmacao.value === senha.value ? null : { diferente: true },
    );
    senha.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => confirmacao.updateValueAndValidity({ emitEvent: false }));
    this.configurarCampos();
    afterNextRender(() => this.focar('h1'));
    this.destruido.onDestroy(() => clearInterval(this.timer));
  }

  private configurarCampos() {
    const { senha, confirmacao, codigo } = this.campos;
    senha.setValidators(
      this.login
        ? Validators.required
        : () => (senhaValida(senha.value) ? null : { requisitos: true }),
    );
    if (this.login || this.novaSenha()) senha.enable();
    else senha.disable();
    if (this.novaSenha()) confirmacao.enable();
    else confirmacao.disable();
    if (this.codigo()) codigo.enable();
    else codigo.disable();
  }

  private focar(seletor: string) {
    this.elemento.nativeElement.querySelector<HTMLElement>(seletor)?.focus();
  }

  mudarEtapa(etapa: 'inicio' | 'codigo' | 'fim') {
    this.etapa.set(etapa);
    this.erroFormulario.set('');
    this.aviso.set('');
    this.formulario.reset({ email: etapa === 'fim' ? '' : this.campos.email.value });
    this.configurarCampos();
    afterNextRender(() => this.focar('h1'), { injector: this.injector });
  }

  private aguardarReenvio() {
    clearInterval(this.timer);
    this.segundos.set(60);
    this.timer = setInterval(() => {
      this.segundos.update((n) => n - 1);
      if (!this.segundos()) clearInterval(this.timer);
    }, 1000);
  }

  async reenviar() {
    if (this.enviando() || this.segundos() || !this.online()) return;
    await this.operarConta(true);
  }

  private async operarConta(reenvio = false) {
    this.enviando.set(true);
    this.erroFormulario.set('');
    this.aviso.set('');
    const { email, senha, codigo } = this.formulario.getRawValue();
    try {
      if (reenvio || !this.codigo()) {
        if (this.cadastro && !reenvio) await this.conta.enviar({ rota: 'registrar', email, senha });
        else
          await this.conta.enviar({
            rota: this.cadastro ? 'reenviar-confirmacao' : 'recuperar-senha',
            email,
          });
        if (this.destruido.destroyed) return;
        this.aguardarReenvio();
        if (reenvio) {
          this.campos.codigo.reset();
          this.aviso.set('Solicitação enviada. Use o código mais recente.');
          this.focar('#acesso-codigo');
        } else this.mudarEtapa('codigo');
      } else {
        if (this.cadastro) await this.conta.enviar({ rota: 'confirmar-email', email, codigo });
        else await this.conta.enviar({ rota: 'redefinir-senha', email, senha, codigo });
        if (!this.destruido.destroyed) this.mudarEtapa('fim');
      }
    } catch (erro) {
      const status = erro instanceof ErroHttpApi ? erro.status : 0;
      this.erroFormulario.set(
        status === 429
          ? 'Muitas tentativas. Aguarde dez minutos e tente novamente.'
          : status === 400 && this.codigo()
            ? 'Confira o código e os requisitos. Se o código expirou, solicite outro.'
            : 'Não foi possível concluir a solicitação. Tente novamente em instantes.',
      );
      if (this.codigo()) this.focar('#acesso-codigo');
    } finally {
      this.enviando.set(false);
    }
  }

  @HostListener('window:online')
  @HostListener('window:offline')
  atualizarConexao(): void {
    this.online.set(navigator.onLine);
  }

  async enviar(): Promise<void> {
    if (this.enviando() || this.sessao.restaurando() || !this.online()) return;
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      afterNextRender(() => this.focar('input.ng-invalid'), { injector: this.injector });
      return;
    }

    if (!this.login) return this.operarConta();
    this.enviando.set(true);
    this.erroFormulario.set('');
    const { email, senha } = this.formulario.getRawValue();
    try {
      await this.sessao.entrar(email, senha);
      this.formulario.controls.senha.setValue('');
      await this.router.navigateByUrl('/dashboard');
    } catch (erro) {
      this.formulario.controls.senha.setValue('');
      this.erroFormulario.set(
        erro instanceof Error ? erro.message : 'Não foi possível entrar na sua conta.',
      );
    } finally {
      this.enviando.set(false);
    }
  }

  async tentarReconectar(): Promise<void> {
    if (this.verificando()) return;
    this.verificando.set(true);
    this.erroFormulario.set('');
    try {
      const estado = await this.sessao.restaurar();
      if (estado === 'autenticada') {
        await this.router.navigateByUrl('/dashboard');
      }
    } finally {
      this.verificando.set(false);
    }
  }
}
