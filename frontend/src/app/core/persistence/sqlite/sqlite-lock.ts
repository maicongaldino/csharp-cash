/** Aguarda a liberação transitória do Worker anterior, sem tomar o lock de outra aba. */
export async function solicitarLockExclusivo(
  locks: Pick<LockManager, 'request'>,
  nome: string,
  executar: (lock: Lock | null) => Promise<void>,
  prazoMs = 2000,
): Promise<void> {
  const controlador = new AbortController();
  const prazo = setTimeout(() => controlador.abort(), prazoMs);
  let concedido = false;
  try {
    await locks.request(nome, { mode: 'exclusive', signal: controlador.signal }, async (lock) => {
      concedido = true;
      clearTimeout(prazo);
      await executar(lock);
    });
  } catch (erro) {
    if (
      !concedido &&
      controlador.signal.aborted &&
      (erro === controlador.signal.reason ||
        (erro instanceof DOMException && erro.name === 'AbortError'))
    ) {
      await executar(null);
      return;
    }
    throw erro;
  } finally {
    clearTimeout(prazo);
  }
}
