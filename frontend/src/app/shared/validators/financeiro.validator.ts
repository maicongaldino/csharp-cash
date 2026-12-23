import type { AbstractControl, ValidationErrors } from '@angular/forms';
import {
  competenciaValida,
  dataCivilValida,
  diaVencimentoValido,
  percentualValido,
  valorMonetarioValido,
} from '../utils/validacao-financeira.util';

export function validarValorPositivo(controle: AbstractControl): ValidationErrors | null {
  return valorMonetarioValido(controle.value, 1) ? null : { valorMonetario: true };
}

export function validarValorNaoNegativo(controle: AbstractControl): ValidationErrors | null {
  return valorMonetarioValido(controle.value) ? null : { valorMonetario: true };
}

export function validarDataCivil(controle: AbstractControl): ValidationErrors | null {
  return dataCivilValida(controle.value) ? null : { dataCivil: true };
}

export function validarCompetenciaOpcional(controle: AbstractControl): ValidationErrors | null {
  return controle.value === null || competenciaValida(controle.value)
    ? null
    : { competencia: true };
}

export function validarDiaVencimento(controle: AbstractControl): ValidationErrors | null {
  return diaVencimentoValido(controle.value) ? null : { diaVencimento: true };
}

export function validarPercentual(controle: AbstractControl): ValidationErrors | null {
  return percentualValido(controle.value) ? null : { percentual: true };
}
