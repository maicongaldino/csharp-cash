/** Nome opcional do objetivo, sem caracteres de controle e com limite em pontos de código. */
export function normalizarNomeObjetivo(nome: string): string {
  if (typeof nome !== 'string' || /\p{Cc}/u.test(nome)) {
    throw new Error('Informe um nome de objetivo válido.');
  }
  const normalizado = nome.trim();
  if ([...normalizado].length > 80) {
    throw new Error('O nome do objetivo deve ter até 80 caracteres.');
  }
  return normalizado;
}
