import { FormBuilder, Validators } from '@angular/forms';
import {
  validarPercentual,
  validarValorNaoNegativo,
} from '../../../shared/validators/financeiro.validator';
import { ConfigUsuario } from '../../../shared/models/config-usuario.model';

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
    objetivoFinanceiro: [
      defaults.objetivoFinanceiro,
      [Validators.required, validarValorNaoNegativo],
    ],
  });
}
