import sqlite3InitModule from './vendor/index.mjs';
import Dexie from './vendor/dexie.mjs';

const medir = async (operacao) => {
  const inicio = performance.now();
  const valor = await operacao();
  return { ms: performance.now() - inicio, valor };
};
const exigir = (condicao, mensagem) => { if (!condicao) throw new Error(mensagem); };
const nome = '/cash-spike.db';
let sqlite, pool, db, dexie;
async function inicializar() {
  const inicioSql = performance.now();
  sqlite = await sqlite3InitModule();
  pool = await sqlite.installOpfsSAHPoolVfs({ name: 'cash-spike', directory: '.cash-spike' });
  db = new pool.OpfsSAHPoolDb(nome);
  db.exec('CREATE TABLE IF NOT EXISTS transacoes (id INTEGER PRIMARY KEY, valor INTEGER NOT NULL, categoria TEXT NOT NULL); CREATE INDEX IF NOT EXISTS idx_categoria ON transacoes(categoria)');
  const msSql = performance.now() - inicioSql;
  const inicioDexie = performance.now();
  dexie = new Dexie('cash-spike-dexie');
  dexie.version(1).stores({ transacoes: 'id,categoria' });
  await dexie.open();
  return { sqlite: sqlite.version.libVersion, dexie: Dexie.version, crossOriginIsolated: self.crossOriginIsolated, msSql, msDexie: performance.now() - inicioDexie };
}
const massa = quantidade => Array.from({ length: quantidade }, (_, i) => ({ id: i + 1, valor: (i % 1000) + 1, categoria: 'cat-' + (i % 10) }));
function inserirSql(dados) {
  db.transaction(() => {
    db.exec('DELETE FROM transacoes');
    const stmt = db.prepare('INSERT INTO transacoes VALUES (?, ?, ?)');
    try { for (const d of dados) { stmt.bind([d.id, d.valor, d.categoria]).step(); stmt.reset(); } }
    finally { stmt.finalize(); }
  });
}
function lerSql() { return db.selectObjects('SELECT id, valor, categoria FROM transacoes ORDER BY id'); }
async function benchmark() {
  const dados = massa(10000);
  const resultado = [];
  for (let i = 0; i < 5; i++) {
    const escritaDexie = await medir(() => dexie.transaction('rw', dexie.transacoes, async () => { await dexie.transacoes.clear(); await dexie.transacoes.bulkAdd(dados); }));
    const escritaSql = await medir(() => inserirSql(dados));
    const leituraDexie = await medir(() => dexie.transacoes.orderBy('id').toArray());
    const leituraSql = await medir(lerSql);
    exigir(leituraDexie.valor.length === dados.length && leituraDexie.valor.every((d, j) => d.id === dados[j].id && d.valor === dados[j].valor && d.categoria === dados[j].categoria), 'Dexie divergente');
    exigir(leituraSql.valor.length === dados.length && leituraSql.valor.every((d, j) => d.id === dados[j].id && d.valor === dados[j].valor && d.categoria === dados[j].categoria), 'SQLite divergente');
    resultado.push({ escritaDexie: escritaDexie.ms, escritaSql: escritaSql.ms, leituraDexie: leituraDexie.ms, leituraSql: leituraSql.ms });
  }
  const backup = pool.exportFile(nome);
  db.close();
  await pool.importDb('/restaurado.db', backup);
  const restaurado = new pool.OpfsSAHPoolDb('/restaurado.db');
  exigir(restaurado.selectValue('SELECT COUNT(*) FROM transacoes') === dados.length, 'Backup SQLite divergente');
  restaurado.close();
  db = new pool.OpfsSAHPoolDb(nome);
  try { db.transaction(() => { db.exec('DELETE FROM transacoes'); throw new Error('falha simulada'); }); } catch {}
  exigir(db.selectValue('SELECT COUNT(*) FROM transacoes') === dados.length, 'Rollback SQLite divergente');
  return { quantidade: dados.length, repeticoes: resultado, backupBytes: backup.byteLength, jsonBytes: new TextEncoder().encode(JSON.stringify(dados)).byteLength };
}
self.onmessage = async ({ data }) => {
  try {
    let valor;
    if (data === 'init') valor = await medir(inicializar);
    else if (data === 'sondar') {
      const d = new Dexie('cash-spike-dexie');
      d.version(1).stores({ transacoes: 'id,categoria' });
      await d.open();
      try { valor = { dexie: await d.transacoes.count() }; } finally { d.close(); }
      try {
        const s = await sqlite3InitModule();
        const p = await s.installOpfsSAHPoolVfs({ name: 'cash-spike', directory: '.cash-spike' });
        const outro = new p.OpfsSAHPoolDb(nome);
        try { valor.sqlite = outro.selectValue('SELECT COUNT(*) FROM transacoes'); } finally { outro.close(); }
      } catch (erro) { valor.sqliteErro = String(erro); }
    }
    else if (data === 'benchmark') valor = await benchmark();
    else if (data === 'offline') {
      const registro = { id: 10001, valor: 99, categoria: 'offline' };
      db.exec({ sql: 'INSERT INTO transacoes VALUES (?, ?, ?)', bind: [registro.id, registro.valor, registro.categoria] });
      await dexie.transacoes.add(registro);
      exigir(db.selectValue('SELECT valor FROM transacoes WHERE id=10001') === 99, 'Escrita SQLite offline');
      exigir((await dexie.transacoes.get(10001))?.valor === 99, 'Escrita Dexie offline');
      valor = { sqlite: db.selectValue('SELECT COUNT(*) FROM transacoes'), dexie: await dexie.transacoes.count() };
    } else if (data === 'integridade') {
      const origem = await dexie.transacoes.orderBy('id').toArray();
      const dados = JSON.parse(JSON.stringify(origem));
      const igual = (a, b) => a.length === b.length && a.every((x, i) =>
        x.id === b[i].id && x.valor === b[i].valor && x.categoria === b[i].categoria);
      exigir(igual(lerSql(), dados), 'Origem divergente');
      const migrado = new pool.OpfsSAHPoolDb('/migrado.db');
      try {
        migrado.exec('CREATE TABLE IF NOT EXISTS transacoes (id INTEGER PRIMARY KEY, valor INTEGER NOT NULL, categoria TEXT NOT NULL)');
        migrado.transaction(() => {
          migrado.exec('DELETE FROM transacoes');
          const stmt = migrado.prepare('INSERT INTO transacoes VALUES (?, ?, ?)');
          try { for (const d of dados) { stmt.bind([d.id, d.valor, d.categoria]).step(); stmt.reset(); } }
          finally { stmt.finalize(); }
        });
        exigir(igual(migrado.selectObjects('SELECT * FROM transacoes ORDER BY id'), dados), 'Migração JSON divergente');
        exigir(migrado.selectValue('PRAGMA integrity_check') === 'ok', 'Integridade SQLite');
        const backup = pool.exportFile('/migrado.db');
        await pool.importDb('/migrado-restaurado.db', backup);
        const restaurado = new pool.OpfsSAHPoolDb('/migrado-restaurado.db');
        try { exigir(igual(restaurado.selectObjects('SELECT * FROM transacoes ORDER BY id'), dados), 'Restauração completa divergente'); }
        finally { restaurado.close(); }
      } finally { migrado.close(); }
      let erroSql = false;
      try { db.transaction(() => { db.exec('DELETE FROM transacoes'); throw new DOMException('Falha simulada', 'QuotaExceededError'); }); }
      catch (erro) { erroSql = erro.name === 'QuotaExceededError'; }
      let erroDexie = false;
      try { await dexie.transaction('rw', dexie.transacoes, async () => { await dexie.transacoes.clear(); throw new DOMException('Falha simulada', 'QuotaExceededError'); }); }
      catch (erro) { erroDexie = erro.name === 'QuotaExceededError'; }
      exigir(erroSql && erroDexie, 'Falha simulada não propagada');
      exigir(igual(lerSql(), dados) && igual(await dexie.transacoes.orderBy('id').toArray(), dados), 'Rollback divergente');
      valor = { registros: dados.length, migracaoJson: true, restauracaoCompleta: true, rollbackSimulado: true, armazenamento: await navigator.storage.estimate() };
    } else if (data === 'contagem') valor = { sqlite: db.selectValue('SELECT COUNT(*) FROM transacoes'), dexie: await dexie.transacoes.count() };
    else if (data === 'reabrir') {
      db.close(); dexie.close();
      db = new pool.OpfsSAHPoolDb(nome); await dexie.open();
      valor = { sqlite: db.selectValue('SELECT COUNT(*) FROM transacoes'), dexie: await dexie.transacoes.count() };
    } else throw new Error('Comando desconhecido');
    self.postMessage({ ok: true, valor });
  } catch (erro) { self.postMessage({ ok: false, erro: String(erro) }); }
};
