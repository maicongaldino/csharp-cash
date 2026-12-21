import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SessaoService } from '../../../core/auth/sessao.service';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { PainelComponent } from '../../../design-system/components/painel/painel.component';
import { CampoFormularioComponent } from '../../../shared/components/campo-formulario/campo-formulario.component';

@Component({
  selector: 'app-entrar-page',
  imports: [
    ReactiveFormsModule,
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
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly parametros = toSignal(inject(ActivatedRoute).queryParamMap);

  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly enviando = signal(false);
  readonly verificando = signal(false);
  readonly erroFormulario = signal('');

  readonly motivoIndisponivel = computed(() => this.parametros()?.get('motivo') === 'indisponivel');
  readonly mensagemErro = computed(() => this.erroFormulario() || this.sessao.erro());

  readonly formulario = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required]],
  });

  @HostListener('window:online')
  @HostListener('window:offline')
  atualizarConexao(): void {
    this.online.set(navigator.onLine);
  }

  async enviar(): Promise<void> {
    if (this.enviando() || this.sessao.restaurando() || !this.online()) return;
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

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
