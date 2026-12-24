import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta } from '@angular/platform-browser';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs';
import { TemaService } from '../../../../core/services/tema.service';

@Component({
  selector: 'app-casca-publica',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './casca-publica.component.html',
  styleUrl: './casca-publica.component.css',
})
export class CascaPublicaComponent {
  readonly tema = inject(TemaService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly meta = inject(Meta);

  readonly temaClaro = computed(() => this.tema.tema() === 'claro');

  readonly atalhos = [
    { rota: '/simuladores', rotulo: 'Início', rotuloCurto: 'Início', exato: true },
    {
      rota: '/simuladores/objetivo',
      rotulo: 'Objetivo e Reserva',
      rotuloCurto: 'Objetivo',
      exato: false,
    },
    {
      rota: '/simuladores/avista-ou-parcelado',
      rotulo: 'À vista vs. Parcelado',
      rotuloCurto: 'À vista × Parc.',
      exato: false,
    },
    {
      rota: '/simuladores/orcamento',
      rotulo: 'Raio-X do Orçamento',
      rotuloCurto: 'Orçamento',
      exato: false,
    },
  ] as const;

  constructor() {
    this.atualizarDescricaoMeta();
    this.router.events
      .pipe(
        filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.atualizarDescricaoMeta());
  }

  alternarTema(): void {
    this.tema.alterar(this.temaClaro() ? 'escuro' : 'claro');
  }

  private atualizarDescricaoMeta(): void {
    let atual: ActivatedRoute | null = this.route;
    while (atual?.firstChild) atual = atual.firstChild;
    const descricao = atual?.snapshot?.data?.['descricao'];
    if (typeof descricao === 'string' && descricao.trim()) {
      this.meta.updateTag({ name: 'description', content: descricao });
    }
  }
}
