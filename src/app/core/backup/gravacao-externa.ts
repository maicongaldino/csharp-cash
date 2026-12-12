/** Contrato mínimo do arquivo externo autorizado pelo usuário. */
export interface ArquivoDeBackupGravavel {
  createWritable(): Promise<{
    write(dados: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
  getFile(): Promise<File>;
}

/** Grava em arquivo autorizado e confere os bytes após fechar a escrita. */
export async function gravarArquivoVerificado(
  destino: ArquivoDeBackupGravavel,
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
