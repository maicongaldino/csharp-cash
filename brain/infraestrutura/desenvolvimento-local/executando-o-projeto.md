# Execução local

Use Node.js 24.22.2 e npm 11.19.1, versões de referência atuais da CI. Na raiz:

```sh
npm ci --strict-peer-deps --strict-allow-scripts
npm start
```

Acesse http://localhost:4300/. Para outro porto, use `npx --no-install ng serve --port 4200` ou o parâmetro necessário. O dev server não substitui o teste da PWA compilada; execute `npm run build -- --configuration production` e `npm run test:app`. Não usar HTTP em IP de rede para validar OPFS em outro aparelho; use contexto seguro e dados fictícios em origem separada.

Use `npm run typecheck`, `npm run lint` e Prettier nos arquivos alterados. Não reformatar toda a base para um ajuste localizado. `npm run git:hooks` instala a validação de commits neste clone; revise hooks preexistentes. `npm run test:rules` valida Git e Brain sem dependências externas.

O baseline Node 22.16.0/Angular 18.2.14 e as primeiras métricas estão preservados em [CASH-0003](../../tarefas/CASH-0003.md); não são mais as versões recomendadas. Consulte [Testes locais](testes.md) e [Hospedagem](../hospedagem.md).
