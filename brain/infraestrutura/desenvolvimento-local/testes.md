# Testes locais

Após instalar pelo lockfile conforme [Execução local](executando-o-projeto.md), execute os mesmos gates da CI:

```sh
node tools/brain/validate.mjs
node --test tests/git-rules.test.mjs tests/brain.test.mjs
npm --prefix frontend run test:coverage
(cd frontend && node tools/testes/contratos.mjs < ../tests/contratos/financeiro.json)
npm --prefix frontend run typecheck
npm --prefix frontend run format:check
node frontend/node_modules/prettier/bin/prettier.cjs --config frontend/.prettierrc.json --check --ignore-unknown tools tests .github .vscode/settings.json
npm --prefix frontend run audit:codigo
npm --prefix frontend run lint
node tools/testes/executar-infraestrutura.mjs
npm --prefix frontend audit --audit-level=low
npm --prefix frontend run build -- --configuration production
npm --prefix frontend run test:app
npm --prefix frontend run test:auth
npm --prefix frontend run demo:capturas -- --sem-capturas --axe
```

- Testes unitários TypeScript: `frontend/tests/**/*.test.ts`; esbuild empacota as suítes em diretório temporário próprio. `test:unit` executa as mesmas suítes sem cobertura. O relatório de cobertura mede os módulos empacotados, não todo o frontend.
- O runner de infraestrutura da raiz descobre as suítes transversais fora de Git e Brain. Em frontend, `tools/testes/suites.mjs` separa unitários com cobertura e contratos Web sem duplicar testes.
- `test:app` usa o build de raiz com o servidor de proxy e API simulada (`servidor-api-teste.mjs`) e valida jornadas autenticadas, PWA, CSP, responsividade e atualização segura em perfil descartável. `test:auth` valida dois navegadores isolados convergindo em tempo real via SignalR, isolamento entre contas, ausência de tokens/WASM e preservação passiva de resíduos legados.
- `demo:capturas -- --axe` gera capturas fictícias e relatório de acessibilidade. `--sem-capturas` economiza arquivos, não elimina a demonstração ou auditoria. Zero violações automáticas não equivale a WCAG integral.
- Defina `CHROME_BIN` com caminho do Chrome/Edge/Chromium quando necessário. Todos os smokes usam origem e perfil temporários, nunca dados reais.
- `npm --prefix frontend run audit:codigo` gera inventário diagnóstico em `frontend/.test-build/inventario-codigo.json`: módulos alcançados desde src/main.ts, referências literais e implícitas de dependências, consumidores e binários do lockfile (somente leitura), classes sem ocorrência literal e folhas de estilo sem caminho alcançável a partir do Angular (incluindo possíveis resíduos de formatos antigos) no workspace, sem depender do Git. Inclui exportações nomeadas sem consumidor identificado, ferramentas sem referência literal e dependências entre features; imports dinâmicos e namespaces são conservadores. Resultados são candidatos a revisão, não prova de código morto.

Para WebDriver, Safari e rollback, veja o [protocolo](../compatibilidade-e-rollback.md). Para escala de histórico, veja [CASH-0073](../../tarefas/CASH-0073.md). O histórico inicial de IndexedDB permanece em [CASH-0004](../../tarefas/CASH-0004.md), não como procedimento vigente.

O campo `arquivosVersionados` lista todos os caminhos do índice Git, inclusive documentação, binários e artefatos históricos que ficam fora da análise de código.

O comando `test:app` permanece único. `executar-aplicacao.mjs` coordena o servidor e o Chrome; `cdp.mjs` encapsula comandos do navegador; `executar-jornadas.mjs` reúne testes funcionais/PWA e `executar-demonstracao.mjs` mantém cenários visuais, axe e capturas. Não duplicar jornadas nem reduzir as asserções para adequar o runner.

## Isolamento e atualização

Execute `node tools/testes/copiar-frontend.mjs` e entre na pasta indicada. Instale com `npm ci --strict-peer-deps --strict-allow-scripts --no-audit` e repita os comandos de produto sem o prefixo. Para comparar dois builds locais com a mesma versão e identidade local, defina CASH_PWA_ANTERIOR com o caminho absoluto do build anterior ao executar test:app. O servidor descartável troca a origem dos arquivos somente durante a verificação de atualização. Não use dados reais.
