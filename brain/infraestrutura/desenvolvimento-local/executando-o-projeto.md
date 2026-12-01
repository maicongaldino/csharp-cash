# Execução local
Comandos observados em package.json: npm ci (lockfile existente), npm start (porta 4300), npm run build, npm run typecheck, npm run lint, npm run format:check. Baseline aprovado no runner Linux com Node 22.16.0/npm 10.9.2, Angular 18.2.14 e CLI 18.2.21: npm ci, typecheck, lint e build de produção. Ver [CASH-0003](../../tarefas/CASH-0003.md) para métricas e alertas de auditoria. Formatação global ainda não validada.

Após clonar, execute `npm run git:hooks` para ativar a validação de commits neste clone. Execute `npm run test:rules` para as regras Git; não requer instalação de dependências. Não substitua hooks preexistentes sem revisar.
