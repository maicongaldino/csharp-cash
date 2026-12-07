import { FormBuilder, Validators } from '@angular/forms';
import { obterDataLocalISO } from '../../../shared/utils/data.util';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';

export function criarFormularioNovoGasto(fb: FormBuilder) {
  return fb.group({
    descricao: ['', [validarTextoObrigatorio]],
    valor: [null as number | null, [Validators.required, Validators.min(0.01)]],
    data: [obterDataLocalISO(), [Validators.required]],
    categoria: ['Geral', [Validators.required]],
    metodoPagamento: ['DINHEIRO', [Validators.required]],
  });
}
