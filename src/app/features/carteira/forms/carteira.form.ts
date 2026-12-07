import { FormBuilder, Validators } from '@angular/forms';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';

export function criarFormularioCartao(fb: FormBuilder) {
  return fb.group({
    nome: ['', [validarTextoObrigatorio]],
    limite: [null as number | null, [Validators.required, Validators.min(0)]],
    cor: ['#a855f7', [Validators.required]],
  });
}
