import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

type TipoDocumentoLegal = 'privacidade' | 'termos';

@Component({
  selector: 'app-documento-legal-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './documento-legal.page.component.html',
  styleUrl: './documento-legal.page.component.css',
})
export class DocumentoLegalPageComponent {
  private readonly route = inject(ActivatedRoute);

  readonly tipo = computed<TipoDocumentoLegal>(() =>
    this.route.snapshot.data['documento'] === 'termos' ? 'termos' : 'privacidade',
  );

  readonly atualizadoEm = '24 de dezembro de 2026';
  readonly emailContato = 'contato@csharpcash.com.br';
}
