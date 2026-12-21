import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PainelComponent } from '../../../design-system/components/painel/painel.component';

@Component({
  selector: 'app-recuperar-acesso-page',
  imports: [RouterLink, PainelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './entrar.page.component.css',
  templateUrl: './recuperar-acesso.page.component.html',
})
export class RecuperarAcessoPageComponent {}
