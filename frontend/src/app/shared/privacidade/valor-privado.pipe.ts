import { inject, Pipe, PipeTransform } from '@angular/core';
import { PrivacidadeService } from './privacidade.service';

@Pipe({ name: 'valorPrivado', pure: false })
export class ValorPrivadoPipe implements PipeTransform {
  private readonly privacidade = inject(PrivacidadeService);
  transform(texto: string | null): string | null {
    return this.privacidade.mascarar(texto);
  }
}
