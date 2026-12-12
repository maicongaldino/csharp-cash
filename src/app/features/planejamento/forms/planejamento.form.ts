import { FormBuilder, Validators, type AbstractControl } from '@angular/forms';
import {
  validarPercentual,
  validarValorNaoNegativo,
} from '../../../shared/validators/financeiro.validator';
import { ConfigUsuario } from '../../../shared/models/config-usuario.model';

import { normalizarNomeObjetivo } from '../../../shared/utils/nome-objetivo.util';

function validarNomeObjetivo(controle: AbstractControl): { nomeObjetivoInvalido: true } | null {
  try {
    normalizarNomeObjetivo(controle.value);
    return null;
  } catch {
    return { nomeObjetivoInvalido: true };
  }
}

export function criarFormularioPlanejamento(fb: FormBuilder, defaults: ConfigUsuario) {
  return fb.nonNullable.group({
    rendaMensal: [defaults.rendaMensal, [Validators.required, validarValorNaoNegativo]],
    metaEconomiaPorcentagem: [
      defaults.metaEconomiaPorcentagem,
      [Validators.required, validarPercentual],
    ],
    dinheiroGuardadoAtual: [
      defaults.dinheiroGuardadoAtual,
      [Validators.required, validarValorNaoNegativo],
    ],
    nomeObjetivoFinanceiro: [defaults.nomeObjetivoFinanceiro, [validarNomeObjetivo]],
    objetivoFinanceiro: [
      defaults.objetivoFinanceiro,
      [Validators.required, validarValorNaoNegativo],
    ],
  });
}
