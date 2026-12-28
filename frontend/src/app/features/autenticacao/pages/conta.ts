import { Injectable, inject } from '@angular/core';
import { ClienteHttpWebService } from '../../../core/http/cliente-http';

export function requisitosSenha(senha: string) {
  const caracteres = Array.from(senha).length;
  return {
    caracteres,
    comprimento: !!senha.trim() && caracteres >= 15,
    bytes: new TextEncoder().encode(senha).length <= 72,
  };
}

export function senhaValida(senha: string) {
  const { comprimento, bytes } = requisitosSenha(senha);
  return comprimento && bytes;
}

type Pedido =
  | { rota: 'registrar'; email: string; senha: string; nome?: string }
  | { rota: 'reenviar-confirmacao' | 'recuperar-senha'; email: string }
  | { rota: 'confirmar-email'; email: string; codigo: string }
  | { rota: 'redefinir-senha'; email: string; codigo: string; senha: string };

@Injectable({ providedIn: 'root' })
export class ContaService {
  private readonly cliente = inject(ClienteHttpWebService);
  enviar({ rota, ...corpo }: Pedido) {
    return this.cliente.requisitar('/auth/' + rota, { metodo: 'POST', preLogin: true, corpo });
  }
}
