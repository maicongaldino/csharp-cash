import { resolverNavegador } from './navegador.mjs';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { recursoSqliteSmoke } from './recursos-sqlite-smoke.mjs';

const perfil = await mkdtemp(join(tmpdir(), 'cash-smoke-'));
let servidor;
try {
  const migracoes = await build({
    entryPoints: ['src/app/core/persistence/sqlite/migrations/migrations.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
  });
  const { aplicarMigrations, VERSAO_BANCO } = await import(
    'data:text/javascript;base64,' +
      Buffer.from(migracoes.outputFiles[0].contents).toString('base64')
  );
  const backupsLegados = new Map();
  for (const versao of [1, 5]) {
    const caminho = join(perfil, 'backup-v' + versao + '.db');
    const dbLegado = new DatabaseSync(caminho);
    try {
      aplicarMigrations(
        {
          exec: (sql) => dbLegado.exec(sql),
          selectValue: (sql) => Object.values(dbLegado.prepare(sql).get())[0],
          transaction(operacao) {
            dbLegado.exec('BEGIN');
            try {
              const resultado = operacao();
              dbLegado.exec('COMMIT');
              return resultado;
            } catch (erro) {
              dbLegado.exec('ROLLBACK');
              throw erro;
            }
          },
        },
        undefined,
        versao,
      );
      dbLegado.exec('UPDATE configuracoes SET renda_mensal_centavos = 34567');
      dbLegado.exec(
        "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('legado', 'Compra antiga', 321, '2024-02-29', 'despesa', 'Casa', 'PIX', NULL)",
      );
    } finally {
      dbLegado.close();
    }
    backupsLegados.set('/sqlite/backup-v' + versao + '.db', {
      caminho,
      bytes: await readFile(caminho),
    });
  }
  const bundle = await build({
    entryPoints: ['tests/sqlite.smoke.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
    tsconfig: 'tsconfig.test.json',
  });
  const worker = await build({
    entryPoints: ['src/app/core/persistence/sqlite/sqlite.worker.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
  });
  servidor = createServer(async (req, res) => {
    const backupLegado = backupsLegados.get(req.url);
    if (backupLegado) {
      res.setHeader('Content-Type', 'application/octet-stream');
      res.end(backupLegado.bytes);
      return;
    }
    if (req.url === '/sqlite/worker.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(worker.outputFiles[0].contents);
      return;
    }
    if (req.url === '/sqlite/worker-falha-na-recuperacao.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(`
        import './worker.js';
        const criarEscritor = FileSystemFileHandle.prototype.createWritable;
        FileSystemFileHandle.prototype.createWritable = async function (...opcoes) {
          const escritor = await criarEscritor.apply(this, opcoes);
          if (this.name === 'csharp-cash-banco-ativo') {
            escritor.close = async () => { throw new DOMException('Falha simulada ao confirmar', 'QuotaExceededError'); };
          }
          return escritor;
        };
      `);
      return;
    }
    const recurso = recursoSqliteSmoke(req.url);
    if (recurso) {
      try {
        const bytes = await readFile(recurso.caminho);
        res.setHeader('Content-Type', recurso.tipo);
        res.end(bytes);
      } catch {
        res.writeHead(404).end();
      }
      return;
    }
    if (req.url?.startsWith('/sqlite/vendor/')) {
      res.writeHead(404).end();
      return;
    }
    if (req.url === '/smoke.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(bundle.outputFiles[0].contents);
    } else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        '<!doctype html><body>SMOKE_PENDENTE<script type="module" src="/smoke.js"></script></body>',
      );
    }
  });
  await new Promise((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', resolve);
  });
  const url = 'http://127.0.0.1:' + servidor.address().port;
  const navegador = spawn(
    resolverNavegador(),
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + perfil,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  try {
    const limite = Date.now() + 90000;
    let porta;
    while (!porta && Date.now() < limite) {
      if (navegador.exitCode !== null) throw new Error('Chrome encerrou antes de iniciar');
      try {
        porta = (await readFile(join(perfil, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
      } catch {}
      if (!porta) await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!porta) throw new Error('Chrome não disponibilizou DevTools');
    const alvo = (await (await fetch('http://127.0.0.1:' + porta + '/json/list')).json()).find(
      (x) => x.type === 'page',
    );
    const ws = new WebSocket(alvo.webSocketDebuggerUrl);
    try {
      await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true });
        ws.addEventListener('error', reject, { once: true });
      });
      let id = 0;
      const comando = (method, params = {}) =>
        new Promise((resolve, reject) => {
          const atual = ++id;
          const timeout = setTimeout(() => {
            ws.removeEventListener('message', receber);
            reject(new Error('Timeout CDP: ' + method));
          }, 5000);
          function receber(evento) {
            const resposta = JSON.parse(evento.data);
            if (resposta.id !== atual) return;
            clearTimeout(timeout);
            ws.removeEventListener('message', receber);
            if (resposta.error) reject(new Error(JSON.stringify(resposta.error)));
            else resolve(resposta.result);
          }
          ws.addEventListener('message', receber);
          ws.send(JSON.stringify({ id: atual, method, params }));
        });
      const benchmark = process.argv.includes('--benchmark');
      await comando('Page.navigate', { url: benchmark ? url + '/?benchmark' : url });
      let resultado = '';
      const fim = Date.now() + 90000;
      while (Date.now() < fim) {
        const resposta = await comando('Runtime.evaluate', {
          expression: 'document.body?.textContent ?? ""',
          returnByValue: true,
        });
        resultado = resposta.result.value ?? '';
        if (resultado.startsWith('SMOKE_OK') || resultado.startsWith('SMOKE_ERRO')) break;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      if (resultado !== 'SMOKE_OK') throw new Error('Smoke falhou: ' + resultado);
      if (benchmark) {
        const resposta = await comando('Runtime.evaluate', {
          expression: 'document.body.dataset.benchmark',
          returnByValue: true,
        });
        const medicoes = JSON.parse(resposta.result.value);
        assert.deepEqual(
          medicoes.map((item) => item.total),
          [1000, 10000, 50000, 100000],
        );
        console.table(medicoes);
      } else {
        const exportado = await comando('Runtime.evaluate', {
          expression: 'document.body.dataset.backup',
          returnByValue: true,
        });
        assert.ok(exportado.result.value, 'Backup ausente.');
        const caminho = join(perfil, 'snapshot.db');
        await writeFile(caminho, Buffer.from(exportado.result.value, 'base64'));
        const copia = new DatabaseSync(caminho, { readOnly: true });
        try {
          assert.equal(copia.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
          assert.equal(copia.prepare('PRAGMA application_id').get().application_id, 0x43415348);
          assert.equal(copia.prepare('PRAGMA user_version').get().user_version, VERSAO_BANCO);
          assert.equal(copia.prepare('PRAGMA foreign_key_check').all().length, 0);
          const config = copia.prepare('SELECT * FROM configuracoes').get();
          assert.equal(config.renda_mensal_centavos, 12345);
          assert.equal(config.objetivo_financeiro_centavos, 9999);
        } finally {
          copia.close();
        }
        for (const { caminho, bytes } of backupsLegados.values()) {
          assert.deepEqual(await readFile(caminho), bytes, 'Backup original foi alterado.');
        }
        console.log('MIGRATION6_BACKUP_OK: recuperação cifrada v5/v6 em WASM/OPFS e reabertura.');
        console.log(
          'Restauração de backup v1 em SQLite WASM e preservação dos bytes originais aprovadas.',
        );
        console.log(
          'Smoke SQLite WASM/OPFS: gravação, concorrência, rollback, reabertura e snapshot .db íntegro e persistência de referência do destino aprovados.',
        );
        console.log(
          'Recuperação: corrupção reconhecida, falhas de entrada e confirmação, banco corrompido preservado e reabertura comprovados.',
        );
      }
    } finally {
      ws.close();
    }
  } finally {
    if (navegador.exitCode === null) {
      const encerrado = new Promise((resolve) => navegador.once('exit', resolve));
      navegador.kill();
      await encerrado;
    }
  }
} finally {
  servidor?.close();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
