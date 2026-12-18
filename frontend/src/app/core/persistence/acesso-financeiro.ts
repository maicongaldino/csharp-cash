import { InjectionToken, type Signal } from '@angular/core';
import type { AppData } from '../../shared/models/app-data.model';
import type { Cartao } from '../../shared/models/cartao.model';
import type { Transacao } from '../../shared/models/transacao.model';
import type { GastoFixo, CondicoesGastoFixo } from '../../shared/models/gasto-fixo.model';

interface Gravacao<T> {
  salvar(registro: T): Promise<void>;
}
interface Remocao {
  remover(id: string): Promise<void>;
}
export interface AcessoFinanceiro {
  readonly estado: Signal<string>;
  readonly mensagem: Signal<string>;
  readonly revisaoDados: Signal<number>;
  carregar(): Promise<AppData>;
  readonly cartoes: Gravacao<Cartao> & {
    definirArquivamento(id: string, arquivado: boolean): Promise<void>;
  };
  readonly configuracao: Gravacao<AppData['config']>;
  readonly transacoes: Gravacao<Transacao> & Remocao;
  readonly fixos: Remocao & {
    salvar(registro: GastoFixo, anterior?: CondicoesGastoFixo): Promise<void>;
  };
  exportarBackup(): Promise<ArrayBuffer>;
  restaurar(
    arquivo: File,
    aguardar: () => Promise<unknown>,
    aplicar: (dados: AppData) => void,
  ): Promise<string>;
  recuperar(arquivo: ArrayBuffer): Promise<AppData>;
}
export const ACESSO_FINANCEIRO = new InjectionToken<AcessoFinanceiro>('Acesso financeiro');
