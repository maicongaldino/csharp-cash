import type { AbstractControl, ValidationErrors } from '@angular/forms';
import { LIMITE_TEXTO_FINANCEIRO } from '../utils/validacao-financeira.util';

/** Valida o texto efetivamente salvo, após a remoção de espaços externos. */
export function validarTextoObrigatorio(controle: AbstractControl): ValidationErrors | null {
  const texto = typeof controle.value === 'string' ? controle.value.trim() : '';
  const tamanho = [...texto].length;
  if (!tamanho) return { required: true };
  if (texto.includes('\0')) return { textoInvalido: true };
  if (tamanho < 2) return { minlength: { requiredLength: 2, actualLength: tamanho } };
  if (tamanho > LIMITE_TEXTO_FINANCEIRO) {
    return { maxlength: { requiredLength: LIMITE_TEXTO_FINANCEIRO, actualLength: tamanho } };
  }
  return null;
}
