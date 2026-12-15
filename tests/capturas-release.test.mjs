import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { capturasRelease, validarCapturaRelease } from '../tools/publicacao/capturas-release.mjs';

test('A galeria usa três nomes fixos que o README incorpora', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.deepEqual(
    [...capturasRelease.keys()],
    ['dashboard-1440-escuro.png', 'dashboard-390-claro.png', 'transacoes-1440-escuro.png'],
  );
  for (const nome of capturasRelease.keys()) {
    assert.ok(readme.includes('/releases/latest/download/' + nome + ')'), nome);
  }
});

test('Galeria homologada é reaproveitada e produção aguarda Environment protegido', async () => {
  const workflow = await readFile(
    new URL('../.github/workflows/validar-release.yml', import.meta.url),
    'utf8',
  );
  const cd = await readFile(
    new URL('../.github/workflows/cd-homologacao.yml', import.meta.url),
    'utf8',
  );
  const registro = await readFile(
    new URL('../tools/publicacao/registro-release.mjs', import.meta.url),
    'utf8',
  );
  assert.equal((cd.match(/npm run demo:capturas/g) ?? []).length, 1);
  assert.ok(!workflow.includes('npm run demo:capturas'));
  assert.ok(cd.indexOf('Arquivar galeria da release') < cd.indexOf('Publicar arquivos estáticos'));
  assert.ok(
    workflow.indexOf('Conferir galeria e preparar pacote') < workflow.indexOf('environment:'),
  );
  assert.ok(workflow.indexOf('environment:') < workflow.indexOf('wrangler deploy '));
  assert.ok(workflow.includes("vars.CASH_FLUXO_RELEASE_V2 == 'true'"));
  assert.ok(workflow.includes('name: producao'));
  assert.ok(workflow.includes('secrets.CASH_TOKEN_PRODUCAO_AMBIENTE'));
  assert.ok(!workflow.includes('secrets.CLOUDFLARE_API_TOKEN_PRODUCAO'));
  assert.ok(workflow.includes('needs: [conferir, publicar]'));
  assert.ok(registro.indexOf('Captura anexada diverge') < registro.indexOf("'--draft=false'"));
});

test('Validação recusa captura truncada, rotulada incorretamente ou grande demais', () => {
  const nome = 'dashboard-390-claro.png';
  assert.throws(() => validarCapturaRelease(nome, Buffer.alloc(32)), /PNG/);
  assert.throws(() => validarCapturaRelease(nome, Buffer.alloc(1024 * 1024 + 1)), /PNG/);
  assert.throws(() => validarCapturaRelease('outro.png', Buffer.alloc(32)), /inesperada/);

  const chunk = (tipo, conteudo) => {
    const bloco = Buffer.alloc(12 + conteudo.length);
    bloco.writeUInt32BE(conteudo.length);
    bloco.write(tipo, 4, 'ascii');
    conteudo.copy(bloco, 8);
    bloco.writeUInt32BE(crc32(bloco.subarray(4, -4)), bloco.length - 4);
    return bloco;
  };
  const cabecalho = Buffer.from('00000186000003840802000000', 'hex');
  const dados = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', cabecalho),
    chunk('IDAT', deflateSync(Buffer.alloc(900 * (1 + 390 * 3)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  assert.doesNotThrow(() => validarCapturaRelease(nome, dados));
  assert.throws(() => validarCapturaRelease(nome, dados.subarray(0, -1)), /PNG/);
  assert.throws(() => validarCapturaRelease('dashboard-1440-escuro.png', dados), /dimensões/);
  dados[41] ^= 1;
  assert.throws(() => validarCapturaRelease(nome, dados), /CRC/);
});
