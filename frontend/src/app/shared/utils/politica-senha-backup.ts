/** Política de criação. Não aplicar à abertura de backups ou verificadores existentes. */
export const MINIMO_NOVA_SENHA_BACKUP = 16;
export const MAXIMO_SENHA_BACKUP = 1024;

export function requisitosSenhaBackup(senha: string) {
  return [
    {
      id: 'tamanho',
      rotulo: '16 a 1024 caracteres',
      atendido: senha.length >= MINIMO_NOVA_SENHA_BACKUP && senha.length <= MAXIMO_SENHA_BACKUP,
    },
    { id: 'maiuscula', rotulo: 'Uma letra maiúscula', atendido: /\p{Lu}/u.test(senha) },
    { id: 'minuscula', rotulo: 'Uma letra minúscula', atendido: /\p{Ll}/u.test(senha) },
    { id: 'numero', rotulo: 'Um número', atendido: /\p{Nd}/u.test(senha) },
    { id: 'especial', rotulo: 'Um caractere especial', atendido: /[\p{P}\p{S}]/u.test(senha) },
  ];
}

export function novaSenhaBackupValida(senha: string, confirmacao: string): boolean {
  return (
    senha === confirmacao && requisitosSenhaBackup(senha).every((requisito) => requisito.atendido)
  );
}

export function exigirNovaSenhaBackup(senha: string, confirmacao: string): void {
  if (senha !== confirmacao) throw new Error('As senhas de recuperação não coincidem.');
  if (!novaSenhaBackupValida(senha, confirmacao)) {
    throw new Error('A senha precisa atender a todos os requisitos de proteção.');
  }
}
