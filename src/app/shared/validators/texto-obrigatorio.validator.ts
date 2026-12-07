import type { AbstractControl, ValidationErrors } from '@angular/forms';

/** Valida o texto que será efetivamente salvo, após a remoção de espaços externos. */
export function validarTextoObrigatorio(controle: AbstractControl): ValidationErrors | null {
  const texto = typeof controle.value === 'string' ? controle.value.trim() : '';
  if (!texto) return { required: true };
  if (texto.length < 2) return { minlength: { requiredLength: 2, actualLength: texto.length } };
  return null;
}
