import { Injectable, signal } from '@angular/core';

export type TipoAviso = 'sucesso' | 'erro' | 'info' | 'atencao';

export interface MensagemAviso {
  id: string;
  tipo: TipoAviso;
  titulo: string;
  texto: string;
}

const TITULOS: Record<TipoAviso, string> = {
  sucesso: 'Tudo certo',
  erro: 'Não foi possível concluir',
  info: 'Informação',
  atencao: 'Atenção',
};

@Injectable({ providedIn: 'root' })
export class ServicoDeAvisos {
  private readonly _mensagens = signal<MensagemAviso[]>([]);
  readonly mensagens = this._mensagens.asReadonly();
  private readonly temporizadores = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly duracoes = new Map<string, number>();

  mostrar(tipo: TipoAviso, texto: string, timeoutMs = tipo === 'erro' ? 0 : 6000): void {
    if (this._mensagens().some((aviso) => aviso.tipo === tipo && aviso.texto === texto)) return;
    const id = crypto.randomUUID();
    const mensagens = this._mensagens();
    // Manter erros até o fechamento explícito; limitar avisos transitórios.
    const transitorios = mensagens.filter((aviso) => aviso.tipo !== 'erro');
    if (tipo !== 'erro' && transitorios.length >= 3) {
      const primeiro = transitorios[0];
      if (primeiro) this.remover(primeiro.id);
    }
    this._mensagens.update((lista) => [...lista, { id, tipo, titulo: TITULOS[tipo], texto }]);
    if (timeoutMs > 0) {
      this.duracoes.set(id, timeoutMs);
      this.retomar(id);
    }
  }

  pausar(id: string): void {
    const timer = this.temporizadores.get(id);
    if (timer !== undefined) clearTimeout(timer);
    this.temporizadores.delete(id);
  }

  retomar(id: string): void {
    const duracao = this.duracoes.get(id);
    if (duracao === undefined || this.temporizadores.has(id)) return;
    this.temporizadores.set(
      id,
      setTimeout(() => this.remover(id), duracao),
    );
  }

  remover(id: string): void {
    this.pausar(id);
    this.duracoes.delete(id);
    this._mensagens.update((lista) => lista.filter((aviso) => aviso.id !== id));
  }

  sucesso(texto: string): void {
    this.mostrar('sucesso', texto);
  }

  erro(texto: string): void {
    this.mostrar('erro', texto);
  }

  info(texto: string): void {
    this.mostrar('info', texto);
  }

  atencao(texto: string): void {
    this.mostrar('atencao', texto);
  }
}
