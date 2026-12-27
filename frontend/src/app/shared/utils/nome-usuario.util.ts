export function normalizarNomeUsuario(nome: string): string {
  return nome
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function nomeUsuarioValido(nome: string): boolean {
  const limpo = normalizarNomeUsuario(nome);
  return limpo.length === 0 || (limpo.length >= 2 && limpo.length <= 60);
}
