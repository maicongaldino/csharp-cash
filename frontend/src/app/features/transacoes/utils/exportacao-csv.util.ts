import type { Transacao } from '../../../shared/models/transacao.model';

/** Protege células textuais contra fórmulas e escapa aspas conforme o formato CSV. */
function escaparTexto(valor: string): string {
  const seguro = /^[\s\uFEFF]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(valor) ? "'" + valor : valor;
  return '"' + seguro.replaceAll('"', '""') + '"';
}

/** Exporta apenas os registros recebidos, preservando o formato decimal do arquivo. */
export function gerarCsvTransacoes(transacoes: readonly Transacao[]): string {
  const cabecalho =
    'id,descricao,valor,data,tipo,categoria,metodoPagamento,origemFixoId,competenciaFixo';
  const linhas = transacoes.map((t) =>
    [
      escaparTexto(t.id),
      escaparTexto(t.descricao),
      t.valor.toFixed(2),
      escaparTexto(t.data),
      escaparTexto(t.tipo),
      escaparTexto(t.categoria),
      escaparTexto(t.metodoPagamento),
      escaparTexto(t.origemFixoId ?? ''),
      escaparTexto(t.competenciaFixo ?? ''),
    ].join(','),
  );
  return [cabecalho, ...linhas].join('\r\n');
}
