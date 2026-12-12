/** O navegador só pode solicitar confirmação; não garante gravação ao fechar a aba. */
export function criarProtecaoSaida(alvo: EventTarget = window) {
  let ativo = false;
  const confirmar = (evento: Event): void => {
    evento.preventDefault();
    // Compatibilidade com navegadores que ainda exigem returnValue no beforeunload.
    if (typeof BeforeUnloadEvent !== 'undefined' && evento instanceof BeforeUnloadEvent) {
      evento.returnValue = 'Há alterações não salvas.';
    }
  };

  function atualizar(proteger: boolean): void {
    if (ativo === proteger) return;
    ativo = proteger;
    if (ativo) alvo.addEventListener('beforeunload', confirmar);
    else alvo.removeEventListener('beforeunload', confirmar);
  }

  return { atualizar, destruir: () => atualizar(false) };
}
