import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { AvisosService } from '../../../core/services/avisos.service';
import { InstalacaoPwaService } from '../../../core/services/instalacao-pwa.service';
import { MovimentoService } from '../../../core/services/movimento.service';
import { NotificacoesService } from '../../../core/services/notificacoes.service';
import { TemaService } from '../../../core/services/tema.service';
import { SincronizacaoService } from '../../../core/sync/sincronizacao.service';
import {
  DATA_BUILD_APLICACAO,
  EXIBIR_METADADOS_TECNICOS,
  METADADOS_BUILD,
  VERSAO_APLICACAO,
} from '../../../core/versao-aplicacao';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { PainelComponent } from '../../../design-system/components/painel/painel.component';

@Component({
  selector: 'app-configuracoes-page',
  imports: [
    CabecalhoPaginaComponent,
    PainelComponent,
    RouterLink,
    BotaoComponent,
    DialogoConfirmacaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './configuracoes.page.component.html',
})
export class ConfiguracoesPageComponent {
  readonly versao = VERSAO_APLICACAO;
  readonly build = METADADOS_BUILD;
  readonly exibirMetadadosTecnicos = EXIBIR_METADADOS_TECNICOS;
  readonly dataBuild = DATA_BUILD_APLICACAO;
  private readonly router = inject(Router);
  private readonly avisos = inject(AvisosService);
  readonly sessao = inject(SessaoService);
  readonly sincronizacao = inject(SincronizacaoService);
  readonly confirmacao = viewChild(DialogoConfirmacaoComponent);
  readonly tema = inject(TemaService);
  readonly movimento = inject(MovimentoService);
  readonly notificacoes = inject(NotificacoesService);
  readonly categoriasNotificacao = [
    { id: 'fixos', nome: 'Contas recorrentes', descricao: 'Vencimentos e pagamentos.' },
    { id: 'planejamento', nome: 'Objetivos', descricao: 'Progresso e conquistas das metas.' },
    { id: 'transacoes', nome: 'Comparação de gastos', descricao: 'Variações nas despesas.' },
  ] as const;
  readonly instalacao = inject(InstalacaoPwaService);
  readonly secoes = [
    { id: 'conta', nome: 'Conta' },
    { id: 'aparencia', nome: 'Aparência' },
    { id: 'notificacoes', nome: 'Notificações' },
    { id: 'sobre', nome: 'Sobre' },
  ] as const;
  private readonly fragmento = toSignal(inject(ActivatedRoute).fragment);
  readonly secaoAtiva = computed(
    () =>
      this.secoes.find((secao) => secao.id === this.fragmento())?.id ??
      (this.fragmento() === 'instalar-aplicativo' ? 'sobre' : 'conta'),
  );

  async sairDestDispositivo(): Promise<void> {
    if (this.sessao.ocupado()) return;
    try {
      await this.sessao.sair(false);
      await this.router.navigateByUrl('/entrar');
    } catch (erro) {
      this.avisos.erro(
        erro instanceof Error ? erro.message : 'Não foi possível encerrar a sessão.',
      );
    }
  }

  confirmarSaidaGlobal(): void {
    if (this.sessao.ocupado()) return;
    this.confirmacao()?.abrir({
      titulo: 'Sair de todos os dispositivos?',
      descricao:
        'Todas as sessões ativas serão encerradas no servidor. Será necessário entrar novamente em cada dispositivo.',
      acao: 'Sair de todos',
      destrutiva: true,
      executar: async () => {
        try {
          await this.sessao.sair(true);
          await this.router.navigateByUrl('/entrar');
        } catch (erro) {
          this.avisos.erro(
            erro instanceof Error ? erro.message : 'Não foi possível encerrar todas as sessões.',
          );
        }
      },
    });
  }
}
