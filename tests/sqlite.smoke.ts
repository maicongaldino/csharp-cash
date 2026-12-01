import { ErroSqlite, SqliteClient } from '../src/app/core/persistence/sqlite/sqlite-client';

function exigir(condicao: boolean, mensagem: string): void {
  if (!condicao) throw new Error(mensagem);
}

function criarCliente(): SqliteClient {
  return new SqliteClient(new Worker('/sqlite/worker.js', { type: 'module' }));
}

async function executar(): Promise<void> {
  const cliente = criarCliente();
  const concorrente = criarCliente();
  try {
    await cliente.inicializar();
    let bloqueado = false;
    try {
      await concorrente.inicializar();
    } catch (erro) {
      bloqueado = erro instanceof ErroSqlite && erro.codigo === 'ocupado';
    }
    exigir(bloqueado, 'O segundo Worker deveria ser bloqueado.');

    await cliente.executar([
      {
        sql: 'UPDATE configuracoes SET renda_mensal_centavos = ?',
        parametros: [12345],
      },
    ]);
    const consulta = {
      sql: 'SELECT renda_mensal_centavos FROM configuracoes',
      parametros: [],
    };
    exigir(
      (await cliente.consultar(consulta))[0]?.['renda_mensal_centavos'] === 12345,
      'Configuração não gravada.',
    );

    let rejeitou = false;
    try {
      await cliente.executar([
        { sql: 'UPDATE configuracoes SET renda_mensal_centavos = ?', parametros: [56789] },
        { sql: 'UPDATE configuracoes SET renda_mensal_centavos = ?', parametros: [-1] },
      ]);
    } catch {
      rejeitou = true;
    }
    exigir(rejeitou, 'Escrita inválida deveria falhar.');
    exigir(
      (await cliente.consultar(consulta))[0]?.['renda_mensal_centavos'] === 12345,
      'Rollback não preservou configuração.',
    );

    await cliente.encerrar();
    await concorrente.inicializar();
    exigir(
      (await concorrente.consultar(consulta))[0]?.['renda_mensal_centavos'] === 12345,
      'Reabertura não preservou os dados.',
    );
  } finally {
    await cliente.encerrar();
    await concorrente.encerrar();
  }
}

executar()
  .then(() => { document.body.textContent = 'SMOKE_OK'; })
  .catch((erro: unknown) => { document.body.textContent = 'SMOKE_ERRO: ' + String(erro); });
