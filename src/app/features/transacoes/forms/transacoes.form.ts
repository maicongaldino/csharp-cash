import { FormBuilder, Validators } from '@angular/forms';
import {
  validarDataCivil,
  validarValorPositivo,
} from '../../../shared/validators/financeiro.validator';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';
import { obterDataLocalISO } from '../../../shared/utils/data.util';

export function criarFormularioTransacao(fb: FormBuilder) {
  return fb.group({
    descricao: ['', [validarTextoObrigatorio]],
    valor: [null as number | null, [Validators.required, validarValorPositivo]],
    data: [obterDataLocalISO(), [Validators.required, validarDataCivil]],
    categoria: ['Outros', [Validators.required]],
    metodoPagamento: ['DINHEIRO', [Validators.required]],
  });
}
