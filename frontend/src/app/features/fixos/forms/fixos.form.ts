import { FormBuilder, Validators } from '@angular/forms';
import {
  validarCompetenciaOpcional,
  validarDiaVencimento,
  validarValorPositivo,
} from '../../../shared/validators/financeiro.validator';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';

export function criarFormularioFixos(fb: FormBuilder) {
  return fb.group({
    descricao: ['', [validarTextoObrigatorio]],
    valor: [null as number | null, [Validators.required, validarValorPositivo]],
    diaVencimento: [1, [Validators.required, validarDiaVencimento]],
    categoria: ['Outros', [Validators.required]],
    metodoPagamento: ['DINHEIRO', [Validators.required]],
    vigenteAte: [null as string | null, [validarCompetenciaOpcional]],
    vigenteDesde: [null as string | null, [validarCompetenciaOpcional]],
  });
}
