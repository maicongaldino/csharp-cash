import { FormBuilder, Validators } from '@angular/forms';
import { validarValorNaoNegativo } from '../../../shared/validators/financeiro.validator';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';

export function criarFormularioCartao(fb: FormBuilder) {
  return fb.group({
    nome: ['', [validarTextoObrigatorio]],
    limite: [null as number | null, [Validators.required, validarValorNaoNegativo]],
    cor: ['#a855f7', [Validators.required]],
  });
}
