import { FormBuilder, Validators } from '@angular/forms';
import {
  validarDataCivil,
  validarValorPositivo,
} from '../../../shared/validators/financeiro.validator';
import { obterDataLocalISO } from '../../../shared/utils/data.util';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';

export function criarFormularioNovoGasto(fb: FormBuilder) {
  return fb.group({
    descricao: ['', [validarTextoObrigatorio]],
    valor: [null as number | null, [Validators.required, validarValorPositivo]],
    data: [obterDataLocalISO(), [Validators.required, validarDataCivil]],
    categoria: ['Geral', [Validators.required]],
    metodoPagamento: ['DINHEIRO', [Validators.required]],
  });
}
