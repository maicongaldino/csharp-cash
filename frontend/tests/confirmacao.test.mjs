import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

test('confirmações de cadastro e exclusão usam a interface da aplicação', async () => {
  const raiz = 'src/app/features';
  const arquivos = await readdir(raiz, { recursive: true, withFileTypes: true });
  for (const arquivo of arquivos.filter(
    (entrada) => entrada.isFile() && entrada.name.endsWith('.ts'),
  )) {
    const caminho = join(arquivo.parentPath, arquivo.name);
    assert.doesNotMatch(await readFile(caminho, 'utf8'), /window\.confirm\(/, caminho);
  }
});
