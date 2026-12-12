import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { validarBrain } from '../tools/brain/validate.mjs';

function tarefa(id, deps = [], status = 'planejada') {
  return (
    '---\nid: ' +
    id +
    '\nstatus: ' +
    status +
    '\nfase: fundacao\ndependencias: [' +
    deps.join(', ') +
    ']\n---\n# Tarefa\n'
  );
}
function validar(alteracoes = {}) {
  const raiz = mkdtempSync(join(tmpdir(), 'cash-brain-'));
  try {
    const arquivos = {
      'brain/INDEX.md': '[Tarefas](tarefas/INDEX.md)\n[Decisões](decisoes/INDEX.md)\n',
      'brain/tarefas/INDEX.md': '[Tarefa](CASH-0001.md)\n',
      'brain/decisoes/INDEX.md': '[ADR](ADR-0001.md)\n',
      'brain/tarefas/CASH-0001.md': tarefa('CASH-0001'),
      'brain/decisoes/ADR-0001.md': '---\nid: ADR-0001\nstatus: aceita\n---\n# Decisão\n',
      ...alteracoes,
    };
    for (const [nome, conteudo] of Object.entries(arquivos)) {
      if (conteudo === null) continue;
      const arquivo = join(raiz, nome);
      mkdirSync(dirname(arquivo), { recursive: true });
      writeFileSync(arquivo, conteudo);
    }
    return validarBrain(raiz);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}
const temErro = (alteracoes, mensagem) =>
  assert.ok(validar(alteracoes).erros.some((x) => x.includes(mensagem)));
test('Brain válido', () => assert.deepEqual(validar().erros, []));
test('Link inexistente', () =>
  temErro({ 'brain/INDEX.md': '[x](ausente.md)' }, 'link local inválido'));
test('Link externo e âncora ignorados', () =>
  assert.deepEqual(
    validar({ 'brain/INDEX.md': '[x](https://example.com) [y](#secao)' }).erros,
    [],
  ));
test('Exemplo em cerca de código ignorado', () =>
  assert.deepEqual(validar({ 'brain/INDEX.md': '~~~md\n[x](ausente.md)\n~~~\n' }).erros, []));
test('Exemplo inline ignorado', () =>
  assert.deepEqual(validar({ 'brain/INDEX.md': '\x60[x](ausente.md)\x60' }).erros, []));
test('Link fora do repo', () =>
  temErro({ 'brain/INDEX.md': '[x](../../fora.md)' }, 'link local inválido'));
test('Índice ausente', () => temErro({ 'brain/INDEX.md': null }, 'índice obrigatório ausente'));
test('YAML ausente', () =>
  temErro({ 'brain/tarefas/CASH-0001.md': '# Tarefa' }, 'front matter YAML'));
test('YAML malformado', () =>
  temErro(
    { 'brain/tarefas/CASH-0001.md': tarefa('CASH-0001').replace('fase:', 'fase') },
    'linha YAML inválida',
  ));
test('Chave duplicada', () =>
  temErro(
    {
      'brain/tarefas/CASH-0001.md': tarefa('CASH-0001').replace(
        'status: planejada',
        'status: planejada\nstatus: integrada',
      ),
    },
    'chave YAML duplicada',
  ));
test('ID divergente', () =>
  temErro({ 'brain/tarefas/CASH-0001.md': tarefa('CASH-0002') }, 'ID inválido'));
test('ID duplicado', () =>
  temErro({ 'brain/tarefas/CASH-0002.md': tarefa('CASH-0001') }, 'ID duplicado'));
test('Status inválido', () =>
  temErro({ 'brain/tarefas/CASH-0001.md': tarefa('CASH-0001', [], 'feito') }, 'status inválido'));
test('Fase inválida', () =>
  temErro(
    { 'brain/tarefas/CASH-0001.md': tarefa('CASH-0001').replace('fundacao', 'outra') },
    'fase inválida',
  ));
test('Lista inválida', () =>
  temErro(
    { 'brain/tarefas/CASH-0001.md': tarefa('CASH-0001').replace('[]', '[qualquer]') },
    'lista de dependências inválida',
  ));
test('Dependência inexistente', () =>
  temErro(
    { 'brain/tarefas/CASH-0001.md': tarefa('CASH-0001', ['CASH-9999']) },
    'dependência inexistente',
  ));
test('Dependência duplicada', () =>
  temErro(
    { 'brain/tarefas/CASH-0002.md': tarefa('CASH-0002', ['CASH-0001', 'CASH-0001']) },
    'dependência duplicada',
  ));
test('Ciclo de dependências', () =>
  temErro(
    {
      'brain/tarefas/CASH-0001.md': tarefa('CASH-0001', ['CASH-0002']),
      'brain/tarefas/CASH-0002.md': tarefa('CASH-0002', ['CASH-0001']),
    },
    'ciclo de dependências',
  ));
test('Autodependência', () =>
  temErro(
    { 'brain/tarefas/CASH-0001.md': tarefa('CASH-0001', ['CASH-0001']) },
    'ciclo de dependências',
  ));
test('Integração com dependência pendente', () =>
  temErro(
    { 'brain/tarefas/CASH-0002.md': tarefa('CASH-0002', ['CASH-0001'], 'integrada') },
    'dependência não integrada',
  ));
test('ADR com status inválido', () =>
  temErro(
    { 'brain/decisoes/ADR-0001.md': '---\nid: ADR-0001\nstatus: feita\n---\n# ADR\n' },
    'status inválido',
  ));
