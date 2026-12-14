import { DIRETORIO_BACKUPS_SEGURANCA } from '../src/app/core/persistence/sqlite/backup-seguranca';
import {
  obterPreferenciasBackup,
  preferenciasIniciais,
  salvarPreferenciasBackup,
} from '../src/app/core/backup/armazenamento-destino';
import { pastaAutorizada, selecionarDestinoBackup } from '../src/app/core/backup/destino-de-backup';
import { ErroSqlite, SqliteClient } from '../src/app/core/persistence/sqlite/sqlite-client';
import { VERSAO_BANCO } from '../src/app/core/persistence/sqlite/migrations/migrations';
import {
  criptografarBackup,
  descriptografarBackup,
  hashBackup,
  importarSenhaBackup,
} from '../src/app/core/backup/criptografia-backup';

import { DadosFinanceirosRepository } from '../src/app/core/repositories/dados-financeiros.repository';
import { CartaoRepository } from '../src/app/core/repositories/cartao.repository';
import { GastoFixoRepository } from '../src/app/core/repositories/gasto-fixo.repository';
import { TransacaoRepository } from '../src/app/core/repositories/transacao.repository';
import { ConfiguracaoRepository } from '../src/app/core/repositories/configuracao.repository';

async function testarRepositories(cliente: SqliteClient): Promise<void> {
  const cartoes = new CartaoRepository(cliente);
  const fixos = new GastoFixoRepository(cliente);
  const transacoes = new TransacaoRepository(cliente);
  const configuracao = new ConfiguracaoRepository(cliente);
  await cartoes.salvar({ id: 'cartao', nome: "Cartão 'teste'", cor: '#000', limite: 10.23 });
  exigir((await cartoes.listar())[0]?.limite === 10.23, 'Limite divergente.');
  await cartoes.salvar({ id: 'cartao', nome: 'Alterado', cor: '#fff' });
  exigir((await cartoes.listar())[0]?.limite === undefined, 'Limite opcional divergente.');
  await fixos.salvar({
    id: 'fixo',
    descricao: 'Conta',
    valor: 25.19,
    diaVencimento: 5,
    categoria: 'Casa',
    metodoPagamento: 'cartao',
    vigenteDesde: '2026-01',
  });
  exigir((await fixos.listar())[0]?.valor === 25.19, 'Gasto fixo divergente.');
  exigir((await fixos.listar())[0]?.vigenteDesde === '2026-01', 'Competência inicial perdida.');
  await transacoes.salvar({
    id: 'transacao',
    descricao: "Compra 'teste'",
    valor: 0.1 + 0.2,
    data: '2026-01-05',
    tipo: 'despesa',
    categoria: 'Casa',
    metodoPagamento: 'cartao',
    origemFixoId: 'fixo',
    competenciaFixo: '2025-12',
  });
  exigir((await transacoes.listar())[0]?.valor === 0.3, 'Centavos divergentes.');
  exigir((await transacoes.listar())[0]?.competenciaFixo === '2025-12', 'Competência perdida.');
  exigir((await transacoes.listar())[0]?.data === '2026-01-05', 'Data efetiva perdida.');
  await cartoes.definirArquivamento('cartao', true);
  exigir((await cartoes.listar())[0]?.arquivado === true, 'Cartão não arquivado.');
  exigir((await cartoes.listar())[0]?.nome === 'Alterado', 'Identificação histórica perdida.');
  exigir((await fixos.listar())[0]?.metodoPagamento === 'cartao', 'Vínculo do fixo perdido.');
  exigir(
    (await transacoes.listar())[0]?.metodoPagamento === 'cartao',
    'Vínculo da transação perdido.',
  );
  await cartoes.definirArquivamento('cartao', false);
  exigir((await cartoes.listar())[0]?.arquivado === false, 'Cartão não reativado.');
  const original = (await fixos.listar())[0];
  exigir(!!original, 'Gasto fixo ausente antes do reajuste.');
  if (!original) throw new Error('Gasto fixo ausente.');
  await fixos.salvar(
    { ...original, valor: 35.19, vigenteDesde: '2026-03' },
    { ...original, vigenteAte: '2026-02' },
  );
  const atualizado = (await fixos.listar())[0];
  exigir(atualizado?.valor === 35.19, 'Reajuste não persistido.');
  exigir(atualizado?.historico?.[0]?.valor === 25.19, 'Valor histórico perdido.');
  exigir(atualizado?.historico?.[0]?.vigenteAte === '2026-02', 'Vigência histórica perdida.');
  await fixos.remover('fixo');
  exigir((await fixos.listar()).length === 0, 'Gasto fixo não removido.');
  exigir((await transacoes.listar())[0]?.origemFixoId === 'fixo', 'Histórico perdido.');
  await transacoes.remover('transacao');
  exigir((await transacoes.listar()).length === 0, 'Transação não removida.');
  const config = await configuracao.obter();
  await configuracao.salvar({
    ...config,
    objetivoFinanceiro: 99.99,
    nomeObjetivoFinanceiro: 'Minha R3',
  });
  exigir((await configuracao.obter()).objetivoFinanceiro === 99.99, 'Configuração divergente.');
  exigir(
    (await configuracao.obter()).nomeObjetivoFinanceiro === 'Minha R3',
    'Nome do objetivo divergente.',
  );
}

function exigir(condicao: boolean, mensagem: string): void {
  if (!condicao) throw new Error(mensagem);
}

function criarCliente(worker = '/sqlite/worker.js'): SqliteClient {
  return new SqliteClient(new Worker(worker, { type: 'module' }), '/sqlite/vendor/index.mjs');
}

async function testarDestino(): Promise<void> {
  const preferencias = await obterPreferenciasBackup();
  exigir(preferencias.destino === null, 'Destino inicial deveria estar vazio.');
  const cancelado = await selecionarDestinoBackup(async () => {
    throw new DOMException('Cancelado', 'AbortError');
  });
  exigir(cancelado.estado === 'cancelado', 'Cancelamento não reconhecido.');
  exigir(
    (await selecionarDestinoBackup()).estado === 'indisponivel',
    'Compatibilidade divergente.',
  );

  // Usa handle nativo serializável em perfil descartável; não abre o seletor do sistema.
  const raiz = await navigator.storage.getDirectory();
  const nome = 'destino-smoke';
  const handle = await raiz.getDirectoryHandle(nome, { create: true });
  try {
    if (!pastaAutorizada(handle)) throw new Error('Handle de pasta incompatível.');
    const selecionado = await selecionarDestinoBackup(async () => handle);
    exigir(selecionado.estado === 'selecionado', 'Destino não selecionado.');
    if (selecionado.estado !== 'selecionado') throw new Error('Seleção ausente.');
    await salvarPreferenciasBackup({ ...preferencias, destino: selecionado.destino });
    const { destino } = await obterPreferenciasBackup();
    exigir(destino !== null && (await destino.isSameEntry(handle)), 'Referência não preservada.');
    await salvarPreferenciasBackup(preferenciasIniciais());
    exigir((await obterPreferenciasBackup()).destino === null, 'Destino não desvinculado.');
    const pastaPreservada = await raiz.getDirectoryHandle(nome);
    exigir(await pastaPreservada.isSameEntry(handle), 'Desvinculação alterou a pasta.');
  } finally {
    await salvarPreferenciasBackup(preferenciasIniciais());
    await raiz.removeEntry(nome);
  }
}

async function testarRecuperacao(arquivo: ArrayBuffer): Promise<void> {
  // Corrompe apenas o SQLite do perfil descartável, preservando os metadados do VFS.
  const raiz = await navigator.storage.getDirectory();
  const vfs = await raiz.getDirectoryHandle('.cash-sqlite');
  const opacos = await vfs.getDirectoryHandle('.opaque');
  const decodificador = new TextDecoder();
  let original: FileSystemFileHandle | undefined;
  for await (const entrada of opacos.values()) {
    if (entrada.kind !== 'file') continue;
    const handle = await opacos.getFileHandle(entrada.name);
    const cabecalho = await (await handle.getFile()).slice(0, 32).arrayBuffer();
    if (decodificador.decode(cabecalho).startsWith('/csharp-cash.db\0')) original = handle;
  }
  if (!original) throw new Error('Banco ativo ausente no perfil descartável.');
  const escritor = await original.createWritable({ keepExistingData: true });
  await escritor.write({ type: 'write', position: 4096, data: new Uint8Array(16) });
  await escritor.close();
  const corrompido = new Uint8Array(await (await original.getFile()).arrayBuffer());

  const clienteComFalha = criarCliente('/sqlite/worker-falha-na-recuperacao.js');
  try {
    await clienteComFalha.recuperar(arquivo.slice(0)).then(
      () => {
        throw new Error('Recuperação confirmou após falha de gravação.');
      },
      (erro: unknown) =>
        exigir(
          erro instanceof Error && erro.message.includes('Falha simulada ao confirmar'),
          'Falha de gravação não reconhecida.',
        ),
    );
  } finally {
    await clienteComFalha.encerrar();
  }

  const cliente = criarCliente();
  try {
    await cliente.inicializar().then(
      () => {
        throw new Error('O banco corrompido abriu normalmente.');
      },
      (erro: unknown) =>
        exigir(
          erro instanceof ErroSqlite && erro.codigo === 'corrompido',
          'Corrupção não reconhecida.',
        ),
    );
    await cliente.recuperar(new ArrayBuffer(128)).then(
      () => {
        throw new Error('Recuperação aceitou arquivo inválido.');
      },
      (erro: unknown) =>
        exigir(
          erro instanceof Error && erro.message.includes('não é um banco SQLite'),
          'Validação ausente.',
        ),
    );
    await cliente.recuperar(arquivo);
    const dados = await new DadosFinanceirosRepository(cliente).obter();
    exigir(dados.config.rendaMensal === 123.45, 'Banco recuperado não carregou valores.');
  } finally {
    await cliente.encerrar();
  }
  const reaberto = criarCliente();
  try {
    await reaberto.inicializar();
    exigir(
      (await new DadosFinanceirosRepository(reaberto).obter()).config.rendaMensal === 123.45,
      'Reabertura não usou o banco recuperado.',
    );
  } finally {
    await reaberto.encerrar();
  }
  const preservado = new Uint8Array(await (await original.getFile()).arrayBuffer());
  exigir(
    preservado.length === corrompido.length &&
      corrompido.every((byte, i) => byte === preservado[i]),
    'Recuperação alterou o arquivo corrompido.',
  );
}

async function executar(): Promise<void> {
  await testarDestino();
  const cliente = criarCliente();
  const concorrente = criarCliente();
  let copiaParaRecuperar: ArrayBuffer | undefined;
  try {
    await cliente.inicializar();
    const inicial = await new DadosFinanceirosRepository(cliente).obter();
    exigir(inicial.config.rendaMensal === 0, 'Configuração inicial divergente.');
    exigir(
      inicial.transacoes.length + inicial.fixos.length + inicial.cartoes.length === 0,
      'O banco inicial deveria estar vazio.',
    );
    await testarRepositories(cliente);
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

    // O arquivo deve representar o estado confirmado, mesmo após novas escritas.
    const arquivo = await cliente.exportarBackup();
    const bytes = new Uint8Array(arquivo);
    exigir(
      new TextDecoder().decode(bytes.subarray(0, 15)) === 'SQLite format 3',
      'Formato inválido.',
    );
    document.body.dataset['backup'] = btoa(
      Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''),
    );
    const nomeSeguranca = await cliente.criarBackupSeguranca();
    const raiz = await navigator.storage.getDirectory();
    const diretorio = await raiz.getDirectoryHandle(DIRETORIO_BACKUPS_SEGURANCA);
    const handleSeguranca = await diretorio.getFileHandle(nomeSeguranca);
    const copiaSeguranca = new Uint8Array(await (await handleSeguranca.getFile()).arrayBuffer());
    exigir(
      copiaSeguranca.length === bytes.length &&
        bytes.every((byte, i) => byte === copiaSeguranca[i]),
      'Cópia de segurança divergente.',
    );
    await cliente.executar([
      { sql: 'UPDATE configuracoes SET renda_mensal_centavos = ?', parametros: [23456] },
    ]);
    // O Worker novo precisa aguardar a liberação real, sem tomar o lock do anterior.
    const reabertura = concorrente.inicializar();
    void reabertura.catch(() => undefined);
    const limiteLock = performance.now() + 1500;
    let aguardandoLock = false;
    while (performance.now() < limiteLock) {
      const locks = await navigator.locks.query();
      aguardandoLock = locks.pending?.some((lock) => lock.name === 'csharp-cash-sqlite') === true;
      if (aguardandoLock) break;
      await new Promise<void>((resolver) => setTimeout(resolver, 20));
    }
    exigir(aguardandoLock, 'O Worker novo não aguardou a liberação do lock exclusivo.');
    await cliente.encerrar();
    await reabertura;
    exigir(
      (await concorrente.consultar(consulta))[0]?.['renda_mensal_centavos'] === 23456,
      'Reabertura não preservou os dados.',
    );
    const dados = await new DadosFinanceirosRepository(concorrente).obter();
    exigir(dados.config.rendaMensal === 234.56, 'Hidratação da renda divergente.');
    exigir(dados.config.objetivoFinanceiro === 99.99, 'Hidratação do objetivo divergente.');
    let rejeitouArquivo = false;
    try {
      await concorrente.restaurar(new ArrayBuffer(128));
    } catch {
      rejeitouArquivo = true;
    }
    exigir(rejeitouArquivo, 'Arquivo inválido foi aceito.');
    exigir(
      (await concorrente.consultar(consulta))[0]?.['renda_mensal_centavos'] === 23456,
      'Restauração inválida alterou o ativo.',
    );
    const copiaAnterior = await concorrente.restaurar(arquivo.slice(0));
    copiaParaRecuperar = arquivo.slice(0);
    const anterior = await diretorio.getFileHandle(copiaAnterior);
    exigir((await anterior.getFile()).size > 100, 'Restauração sem cópia anterior.');
    exigir(
      (await concorrente.consultar(consulta))[0]?.['renda_mensal_centavos'] === 12345,
      'Restauração válida não recuperou os valores.',
    );

    const legado = await fetch('/sqlite/backup-v1.db');
    exigir(legado.ok, 'Fixture de backup v1 indisponível.');
    const reciboLegado = await concorrente.restaurar(await legado.arrayBuffer());
    exigir(
      (await (await diretorio.getFileHandle(reciboLegado)).getFile()).size > 100,
      'Restauração v1 sem cópia do banco anterior.',
    );
    exigir(
      (await concorrente.consultar(consulta))[0]?.['renda_mensal_centavos'] === 34567,
      'Restauração v1 não recuperou configuração.',
    );
    const transacoesLegadas = await new TransacaoRepository(concorrente).listar();
    exigir(
      transacoesLegadas.length === 1 &&
        transacoesLegadas[0]?.id === 'legado' &&
        transacoesLegadas[0].data === '2024-02-29' &&
        transacoesLegadas[0].valor === 3.21,
      'Restauração v1 não preservou o histórico.',
    );
    exigir(
      (await concorrente.consultar({ sql: 'PRAGMA user_version', parametros: [] }))[0]?.[
        'user_version'
      ] === VERSAO_BANCO,
      'Restauração antiga não preservou o schema atual.',
    );

    const copiaReaberta = new Uint8Array(await (await handleSeguranca.getFile()).arrayBuffer());
    exigir(
      bytes.every((byte, i) => byte === copiaReaberta[i]) && bytes.length === copiaReaberta.length,
      'Cópia de segurança alterada após nova escrita e reabertura.',
    );
    const recuperacao = criarCliente();
    try {
      await recuperacao.recuperar(arquivo.slice(0)).then(
        () => {
          throw new Error('Recuperação substituiu o banco de outra aba.');
        },
        (erro: unknown) =>
          exigir(
            erro instanceof ErroSqlite && erro.codigo === 'ocupado',
            'Concorrência não reconhecida.',
          ),
      );
    } finally {
      await recuperacao.encerrar();
    }
  } finally {
    await cliente.encerrar();
    await concorrente.encerrar();
  }
  if (!copiaParaRecuperar) throw new Error('Backup para testar recuperação ausente.');
  await testarRecuperacao(copiaParaRecuperar);
  await testarBackupMigration6();
}

/** Recupera backups de duas versões sem substituir o schema por um anterior. */
async function testarBackupMigration6(): Promise<void> {
  const cliente = criarCliente();
  const chave = await importarSenhaBackup('senha fictícia migration seis');
  const repo = new DadosFinanceirosRepository(cliente);
  const nomeObjetivo = 'Objetivo fictício v6';
  const conferir = async (nome: string, quantidade: number) => {
    const dados = await repo.obter();
    exigir(dados.config.rendaMensal === 345.67, 'Renda da fixture v5 perdida.');
    exigir(dados.config.nomeObjetivoFinanceiro === nome, 'Nome do objetivo divergente.');
    exigir(dados.transacoes.length === quantidade, 'Quantidade de transações divergente.');
    const anterior = dados.transacoes.find((t) => t.id === 'legado');
    exigir(anterior?.valor === 3.21, 'Transação anterior à migração perdida.');
    if (quantidade === 2) {
      const posterior = dados.transacoes.find((t) => t.id === 'apos-migration6');
      exigir(posterior?.valor === 56.78, 'Transação posterior à migração perdida.');
    }
    const versoes = await cliente.consultar({ sql: 'PRAGMA user_version', parametros: [] });
    exigir(versoes[0]?.['user_version'] === VERSAO_BANCO, 'Schema atual não preservado.');
  };
  try {
    await cliente.inicializar();
    const resposta = await fetch('/sqlite/backup-v5.db');
    exigir(resposta.ok, 'Fixture v5 indisponível.');
    const anterior = await resposta.arrayBuffer();
    const hashAnterior = await hashBackup(anterior);
    const cifradoV5 = await criptografarBackup(anterior, chave);
    const hashV5 = await hashBackup(cifradoV5);
    await cliente.restaurar(await descriptografarBackup(cifradoV5, chave));
    await conferir('', 1);

    await cliente.executar([
      {
        sql: 'UPDATE configuracoes SET nome_objetivo_financeiro = ?',
        parametros: [nomeObjetivo],
      },
    ]);
    await new TransacaoRepository(cliente).salvar({
      id: 'apos-migration6',
      descricao: 'Compra posterior fictícia',
      valor: 56.78,
      data: '2026-12-02',
      tipo: 'despesa',
      categoria: 'Casa',
      metodoPagamento: 'PIX',
    });
    await conferir(nomeObjetivo, 2);
    const cifradoV6 = await criptografarBackup(await cliente.exportarBackup(), chave);
    const hashV6 = await hashBackup(cifradoV6);

    // Reconstitui o estado anterior e recupera o estado mais recente de uma cópia.
    await cliente.restaurar(await descriptografarBackup(cifradoV5, chave));
    await conferir('', 1);
    await cliente.restaurar(await descriptografarBackup(cifradoV6, chave));
    await conferir(nomeObjetivo, 2);
    const hashAnteriorFinal = await hashBackup(anterior);
    const hashV5Final = await hashBackup(cifradoV5);
    const hashV6Final = await hashBackup(cifradoV6);
    exigir(hashAnteriorFinal === hashAnterior, 'Snapshot v5 original alterado.');
    exigir(hashV5Final === hashV5, 'Backup cifrado v5 alterado.');
    exigir(hashV6Final === hashV6, 'Backup cifrado v6 alterado.');
  } finally {
    await cliente.encerrar();
  }

  const reaberto = criarCliente();
  try {
    await reaberto.inicializar();
    const dados = await new DadosFinanceirosRepository(reaberto).obter();
    exigir(dados.config.nomeObjetivoFinanceiro === nomeObjetivo, 'Nome não persistiu.');
    exigir(dados.transacoes.length === 2, 'Registros perdidos ao reabrir.');
    const anterior = dados.transacoes.find((t) => t.id === 'legado');
    const posterior = dados.transacoes.find((t) => t.id === 'apos-migration6');
    exigir(anterior?.valor === 3.21, 'Valor anterior divergente após reabrir.');
    exigir(posterior?.valor === 56.78, 'Valor posterior divergente após reabrir.');
  } finally {
    await reaberto.encerrar();
  }
}

async function medirBanco(): Promise<void> {
  const cliente = criarCliente();
  const medicoes = [];
  try {
    await cliente.inicializar();
    const repo = new DadosFinanceirosRepository(cliente);
    const chave = await importarSenhaBackup('senha fictícia benchmark');
    let anterior = 0;
    for (const total of [1000, 10000, 50000, 100000]) {
      await cliente.executar([
        {
          sql: `WITH RECURSIVE numeros(i) AS (SELECT ? UNION ALL SELECT i+1 FROM numeros WHERE i < ?)
          INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento)
          SELECT 'bench-'||i, 'Registro fictício '||i, 1234, date('2024-01-01','+'||(i%800)||' days'),
          'despesa', 'Casa', 'PIX' FROM numeros`,
          parametros: [anterior + 1, total],
        },
      ]);
      anterior = total;
      const leituras = [];
      for (let i = 0; i < 5; i++) {
        const inicio = performance.now();
        const dados = await repo.obter();
        leituras.push(performance.now() - inicio);
        exigir(dados.transacoes.length === total, 'Contagem divergente no benchmark.');
      }
      leituras.sort((a, b) => a - b);
      const inicio = performance.now();
      const snapshot = await cliente.exportarBackup();
      const exportacaoMs = performance.now() - inicio;
      const inicioCifra = performance.now();
      await criptografarBackup(snapshot, chave);
      medicoes.push({
        total,
        leituraMedianaMs: leituras[2],
        exportacaoMs,
        cifraMs: performance.now() - inicioCifra,
        bytes: snapshot.byteLength,
      });
    }
    document.body.dataset['benchmark'] = JSON.stringify(medicoes);
  } finally {
    await cliente.encerrar();
  }
}

(location.search === '?benchmark' ? medirBanco() : executar())
  .then(() => {
    document.body.textContent = 'SMOKE_OK';
  })
  .catch((erro: unknown) => {
    document.body.textContent = 'SMOKE_ERRO: ' + String(erro);
  });
