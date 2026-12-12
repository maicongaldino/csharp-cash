import {
  LIMITE_ARQUIVO_RESTAURACAO,
  validarArquivoSqlite,
} from '../persistence/sqlite/restauracao';

/** Formato v1: magic (8), salt (16), nonce (12), conteúdo AES-GCM com tag de 128 bits. */
const MAGIC = new TextEncoder().encode('CASHBKP1');
const TAMANHO_SALT = 16;
const TAMANHO_NONCE = 12;
const TAMANHO_TAG = 16;
const TAMANHO_CABECALHO = MAGIC.length + TAMANHO_SALT + TAMANHO_NONCE;
const ITERACOES_PBKDF2 = 600_000;
const VERIFICADOR = new TextEncoder().encode('CASH:verificador-de-backup:v1');

export const EXTENSAO_BACKUP = '.cashbackup';
export const LIMITE_BACKUP_CRIPTOGRAFADO =
  LIMITE_ARQUIVO_RESTAURACAO + TAMANHO_CABECALHO + TAMANHO_TAG;

/** A chave de derivação não é exportável nem deve ser persistida. */
export async function importarSenhaBackup(senha: string): Promise<CryptoKey> {
  if (senha.length < 12 || senha.length > 1024) {
    throw new Error('Use uma senha de recuperação entre 12 e 1024 caracteres.');
  }
  const bytes = new TextEncoder().encode(senha);
  try {
    return await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
  } finally {
    bytes.fill(0);
  }
}

async function derivarChave(chave: CryptoKey, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERACOES_PBKDF2 },
    chave,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function cifrar(conteudo: BufferSource, chave: CryptoKey): Promise<ArrayBuffer> {
  const salt = crypto.getRandomValues(new Uint8Array(TAMANHO_SALT));
  const iv = crypto.getRandomValues(new Uint8Array(TAMANHO_NONCE));
  const cabecalho = new Uint8Array(TAMANHO_CABECALHO);
  cabecalho.set(MAGIC);
  cabecalho.set(salt, MAGIC.length);
  cabecalho.set(iv, MAGIC.length + TAMANHO_SALT);
  const derivada = await derivarChave(chave, salt);
  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: cabecalho, tagLength: 128 },
    derivada,
    conteudo,
  );
  const arquivo = new Uint8Array(cabecalho.length + cifrado.byteLength);
  arquivo.set(cabecalho);
  arquivo.set(new Uint8Array(cifrado), cabecalho.length);
  return arquivo.buffer;
}

export function backupCriptografado(arquivo: ArrayBuffer): boolean {
  const bytes = new Uint8Array(arquivo);
  return bytes.length >= MAGIC.length && MAGIC.every((byte, i) => byte === bytes[i]);
}

async function decifrar(arquivo: ArrayBuffer, chave: CryptoKey): Promise<ArrayBuffer> {
  if (
    arquivo.byteLength < TAMANHO_CABECALHO + TAMANHO_TAG ||
    arquivo.byteLength > LIMITE_BACKUP_CRIPTOGRAFADO ||
    !backupCriptografado(arquivo)
  ) {
    throw new Error('Formato ou versão do backup criptografado incompatível.');
  }
  const cabecalho = new Uint8Array(arquivo, 0, TAMANHO_CABECALHO);
  const salt = cabecalho.slice(MAGIC.length, MAGIC.length + TAMANHO_SALT);
  const iv = cabecalho.slice(MAGIC.length + TAMANHO_SALT);
  const derivada = await derivarChave(chave, salt);
  try {
    return await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: cabecalho, tagLength: 128 },
      derivada,
      new Uint8Array(arquivo, TAMANHO_CABECALHO),
    );
  } catch {
    throw new Error('Senha incorreta ou backup danificado.');
  }
}

export async function criptografarBackup(
  snapshot: ArrayBuffer,
  chave: CryptoKey,
): Promise<ArrayBuffer> {
  validarArquivoSqlite(snapshot);
  return cifrar(snapshot, chave);
}

export async function descriptografarBackup(
  arquivo: ArrayBuffer,
  chave: CryptoKey,
): Promise<ArrayBuffer> {
  const snapshot = await decifrar(arquivo, chave);
  validarArquivoSqlite(snapshot);
  return snapshot;
}

/** Verificador autenticado sem senha ou chave armazenadas; usa salt/nonce próprios. */
export function criarVerificadorBackup(chave: CryptoKey): Promise<ArrayBuffer> {
  return cifrar(VERIFICADOR, chave);
}

export async function validarChaveBackup(
  verificador: ArrayBuffer,
  chave: CryptoKey,
): Promise<void> {
  if (verificador.byteLength !== TAMANHO_CABECALHO + TAMANHO_TAG + VERIFICADOR.length) {
    throw new Error('Configuração de proteção do backup inválida.');
  }
  const texto = new Uint8Array(await decifrar(verificador, chave));
  if (texto.length !== VERIFICADOR.length || !VERIFICADOR.every((byte, i) => byte === texto[i])) {
    throw new Error('Configuração de proteção do backup inválida.');
  }
}

export async function hashBackup(arquivo: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', arquivo));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
