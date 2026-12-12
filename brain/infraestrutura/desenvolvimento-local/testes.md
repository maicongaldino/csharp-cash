# Testes locais

Após instalar pelo lockfile conforme [Execução local](executando-o-projeto.md), execute os mesmos gates da CI:

```sh
npm run brain:check
npm run test:rules
npm run test:coverage
node --test tests/sqlite-migrations.test.mjs
npm run typecheck
npm run format:check
npm run lint
npm run test:smoke
npm run test:publicacao
npm audit --audit-level=low
npm run build -- --configuration production
npm run test:app
npm run demo:capturas -- --sem-capturas --axe
```

- Testes unitários TypeScript: `tests/**/*.test.ts`; esbuild empacota as suítes em diretório temporário próprio. `test:unit` executa as mesmas suítes sem cobertura. O relatório de cobertura mede os módulos empacotados, não todo o frontend.
- `test:publicacao` descobre os testes de infraestrutura `.test.mjs` não pertencentes às suítes explícitas de regras, migrations ou unitários. `tools/testes/suites.mjs` classifica os testes sem duplicação; smoke de navegador permanece separado.
- `test:smoke` exercita SQLite WASM, Worker, OPFS, migrations, concorrência e restauração. `test:app` usa o build de raiz e valida as jornadas reais, PWA e armazenamento em perfil descartável. O ambiente SQLite ativo substituiu IndexedDB/Dexie.
- `demo:capturas -- --axe` gera capturas fictícias e relatório de acessibilidade. `--sem-capturas` economiza arquivos, não elimina a demonstração ou auditoria. Zero violações automáticas não equivale a WCAG integral.
- Defina `CHROME_BIN` com caminho do Chrome/Edge/Chromium quando necessário. Todos os smokes usam origem e perfil temporários, nunca dados reais.
- `npm run audit:codigo` gera inventário diagnóstico em `.test-build/inventario-codigo.json`: módulos alcançados desde src/main.ts, referências literais e implícitas de dependências, consumidores e binários do lockfile (somente leitura), classes sem ocorrência literal e folhas de estilo sem caminho alcançável a partir do Angular (incluindo possíveis resíduos de formatos antigos) e todos os caminhos históricos versionados. Inclui exportações nomeadas sem consumidor identificado, ferramentas sem referência literal e dependências entre features; imports dinâmicos e namespaces são conservadores. Resultados são candidatos a revisão, não prova de código morto.

Para WebDriver, Safari e rollback, veja o [protocolo](../compatibilidade-e-rollback.md). Para escala de histórico, veja [CASH-0073](../../tarefas/CASH-0073.md). O histórico inicial de IndexedDB permanece em [CASH-0004](../../tarefas/CASH-0004.md), não como procedimento vigente.

O campo `arquivosVersionados` lista todos os caminhos do índice Git, inclusive documentação, binários e artefatos históricos que ficam fora da análise de código.

O comando `test:app` permanece único. `executar-aplicacao.mjs` coordena o servidor e o Chrome; `cdp.mjs` encapsula comandos do navegador; `executar-jornadas.mjs` reúne testes funcionais/PWA e `executar-demonstracao.mjs` mantém cenários visuais, axe e capturas. Não duplicar jornadas nem reduzir as asserções para adequar o runner.
