import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import {
  capturasRelease,
  validarCapturaRelease,
} from '../frontend/tools/publicacao/capturas-release.mjs';
import { identidadeGaleria, validarGaleria } from '../tools/publicacao/galeria-release.mjs';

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
  assert.equal((cd.match(/npm --prefix frontend run demo:capturas/g) ?? []).length, 1);
  assert.ok(!workflow.includes('npm --prefix frontend run demo:capturas'));
  assert.ok(cd.indexOf('Arquivar galeria da release') < cd.indexOf('Publicar arquivos estáticos'));
  const preparacao = workflow.indexOf('Conferir galeria e preparar pacote');
  assert.ok(preparacao < workflow.indexOf('environment:'));
  assert.ok(workflow.indexOf('environment:') < workflow.indexOf('wrangler deploy '));
  assert.ok(workflow.includes("vars.CASH_DEPLOY_PRODUCAO == 'true'"));
  assert.ok(workflow.includes('name: producao'));
  assert.ok(workflow.includes('secrets.CASH_TOKEN_PRODUCAO_AMBIENTE'));
  assert.ok(!workflow.includes('secrets.CLOUDFLARE_API_TOKEN_PRODUCAO'));
  assert.ok(workflow.includes('needs: [conferir, publicar]'));
  assert.ok(registro.indexOf('Captura anexada diverge') < registro.indexOf("'--draft=false'"));
});

test('Produção usa somente o interruptor administrativo e preserva todos os gates', async () => {
  const workflow = await readFile(
    new URL('../.github/workflows/validar-release.yml', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(workflow, /CASH_FLUXO_RELEASE_V2|\bFLUXO\b/);
  const [conferir, restante] = workflow.split('\n  publicar:\n');
  const [publicar, registro] = restante.split('\n  registrar-release:\n');
  assert.ok(conferir.includes('if [[ "$HABILITADO" == true ]]; then'));
  assert.ok(conferir.includes('node tools/publicacao/resolver-promocao.mjs protecao'));
  assert.ok(conferir.includes('node tools/publicacao/resolver-promocao.mjs master'));
  const condicaoPublicar = publicar.match(/\n    if: (.+)/)?.[1];
  assert.equal(
    condicaoPublicar,
    "needs.conferir.outputs.estado != 'publicada' && needs.conferir.outputs.protegido == 'true' && vars.CASH_DEPLOY_PRODUCAO == 'true' && github.ref == 'refs/heads/master'",
  );
  assert.match(publicar, /\n    environment:\n      name: producao/);
  assert.ok(publicar.includes('test "$HABILITADO" = true'));
  assert.ok(publicar.includes('node tools/publicacao/resolver-promocao.mjs ponta'));
  assert.ok(publicar.includes('secrets.CASH_TOKEN_PRODUCAO_AMBIENTE'));
  assert.equal(
    registro.match(/\n    if: (.+)/)?.[1],
    "needs.publicar.result == 'success' && vars.CASH_DEPLOY_PRODUCAO == 'true' && github.ref == 'refs/heads/master'",
  );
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

test('Galeria_QuandoCandidatoOuReciboDivergir_DeveRejeitarReutilizacao', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'cash-galeria-'));
  try {
    const imagens = join(pasta, 'galeria');
    const candidato = join(pasta, 'dist');
    await mkdir(imagens);
    await mkdir(join(candidato, 'csharp-cash'), { recursive: true });
    await writeFile(join(candidato, 'SHA256SUMS.txt'), 'manifesto fictício');
    await writeFile(join(candidato, 'csharp-cash/metadados-build.json'), '{"commit":"exemplo"}');
    function chunk(tipo, conteudo) {
      const bloco = Buffer.alloc(12 + conteudo.length);
      bloco.writeUInt32BE(conteudo.length);
      bloco.write(tipo, 4, 'ascii');
      conteudo.copy(bloco, 8);
      bloco.writeUInt32BE(crc32(bloco.subarray(4, -4)), bloco.length - 4);
      return bloco;
    }
    for (const [nome, largura] of capturasRelease) {
      const cabecalho = Buffer.alloc(13);
      cabecalho.writeUInt32BE(largura);
      cabecalho.writeUInt32BE(900, 4);
      cabecalho[8] = 8;
      cabecalho[9] = 2;
      const dados = Buffer.concat([
        Buffer.from('89504e470d0a1a0a', 'hex'),
        chunk('IHDR', cabecalho),
        chunk('IDAT', deflateSync(Buffer.alloc(900 * (1 + largura * 3)))),
        chunk('IEND', Buffer.alloc(0)),
      ]);
      await writeFile(join(imagens, nome), dados);
    }
    const origem = {
      commit: 'a'.repeat(40),
      execucao: '42',
      tentativa: '1',
      ramo: 'release/v1.2.0',
    };
    const identidade = identidadeGaleria(imagens, candidato, origem);
    await writeFile(join(imagens, 'galeria.json'), JSON.stringify(identidade));
    assert.doesNotThrow(() => validarGaleria(imagens, candidato, origem));
    const outra = { ...origem, tentativa: '2' };
    assert.throws(() => validarGaleria(imagens, candidato, outra), /não corresponde/);
    await writeFile(join(candidato, 'SHA256SUMS.txt'), 'manifesto alterado');
    assert.throws(() => validarGaleria(imagens, candidato, origem), /não corresponde/);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});
