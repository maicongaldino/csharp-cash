/** Contrato mínimo do arquivo externo autorizado pelo usuário. */
export interface DestinoDeBackup {
  readonly name: string;
  queryPermission(descritor: { mode: 'readwrite' }): Promise<PermissionState>;
  createWritable(): Promise<{
    write(dados: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
  getFile(): Promise<File>;
}

export type ResultadoGravacao =
  | { estado: 'gravado'; nome: string; tamanhoBytes: number; dataIso: string }
  | { estado: 'sem_destino' | 'sem_permissao' };

/** Confirma escrita e leitura do arquivo; não solicita permissões em segundo plano. */
export async function gravarBackupExterno(
  destino: DestinoDeBackup | null,
  preparar: () => Promise<{ blob: Blob }>,
): Promise<ResultadoGravacao> {
  if (!destino) return { estado: 'sem_destino' };
  if ((await destino.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    return { estado: 'sem_permissao' };
  }

  const { blob } = await preparar();
  if ((await destino.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    return { estado: 'sem_permissao' };
  }

  const salvo = await gravarArquivoVerificado(destino, blob);

  return {
    estado: 'gravado',
    nome: destino.name,
    tamanhoBytes: salvo.size,
    dataIso: new Date().toISOString(),
  };
}

/** Grava em arquivo autorizado e confere os bytes após fechar a escrita. */
export async function gravarArquivoVerificado(
  destino: Pick<DestinoDeBackup, 'createWritable' | 'getFile'>,
  blob: Blob,
): Promise<File> {
  if (blob.size < 100) throw new Error('O arquivo de backup está incompleto.');

  const escritor = await destino.createWritable();
  try {
    await escritor.write(blob);
    await escritor.close();
  } catch (erro) {
    // Abortar a escrita temporária preserva o arquivo anterior quando possível.
    await escritor.abort().catch(() => undefined);
    throw erro;
  }

  const salvo = await destino.getFile();
  if (salvo.size !== blob.size) {
    throw new Error('O tamanho do arquivo salvo não corresponde ao backup.');
  }

  const esperado = new Uint8Array(await blob.arrayBuffer());
  const obtido = new Uint8Array(await salvo.arrayBuffer());
  if (!esperado.every((byte, indice) => byte === obtido[indice])) {
    throw new Error('O conteúdo do arquivo salvo não corresponde ao backup.');
  }

  return salvo;
}
