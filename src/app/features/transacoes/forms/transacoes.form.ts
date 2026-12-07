import { FormBuilder, Validators } from '@angular/forms';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';
import { obterDataLocalISO } from '../../../shared/utils/data.util';

export function criarFormularioTransacao(fb: FormBuilder) {
  return fb.group({
    descricao: ['', [validarTextoObrigatorio]],
    valor: [null as number | null, [Validators.required, Validators.min(0.01)]],
    data: [obterDataLocalISO(), [Validators.required]],
    categoria: ['Outros', [Validators.required]],
    metodoPagamento: ['DINHEIRO', [Validators.required]],
  });
}
