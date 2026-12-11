# Git
master é estável; develop é integração e origem de homologação Cloudflare. Preservar ambas; a branch gh-pages é somente histórica e não participa da publicação. Tarefas numeradas: feature/CASH-XXXX, bugfix/CASH-XXXX, refactor/CASH-XXXX; hotfix parte de master e retorna a develop. Ajustes rápidos autorizados podem ter descrição. PR para develop com squash após revisão e checks aplicáveis; master somente por PR autorizado. Sem force push. Remover branches temporárias somente após confirmar integração e ausência de trabalho pendente.
Commits: Gitmoji + tipo(escopo): descrição no infinitivo, título até 72 caracteres. Corpo para alterações relevantes (obrigatório para tipos diferentes de docs/style), trailer Refs: CASH-XXXX correspondente à branch. Hook commit-msg versionado na CASH-0002. Proteção remota ainda pendente de configuração administrativa.
Exemplo: 🐛 fix(persistencia): corrigir hidratação dos dados

## Ferramentas locais

Execute `npm run git:hooks` em cada clone para ativar o hook versionado. O instalador não substitui outro core.hooksPath configurado. Execute `npm run test:rules` para testar a validação. Node nativo, sem novas dependências; versão do ambiente Angular será confirmada na CASH-0003.

O hook confere prefixo de emoji, tipo, escopo, comprimento, separação do corpo, corpo obrigatório e referência correspondente à branch numerada. Não valida catálogo oficial completo de Gitmoji nem infinitivo semanticamente: revisar ambos no diff/PR. Hooks locais podem ser contornados e não substituem CI. Lint e formatação de arquivos staged serão avaliados após o baseline para não bloquear mudanças por falhas preexistentes. A configuração de proteção, squash e exclusão automática de branches no GitHub depende de acesso administrativo; preservar master e develop; não excluir branches históricas ou com trabalho pendente sem autorização.

## Migração para repositório público (CASH-0084)
A política aprovada é manter apenas `develop` e `main` como permanentes; `master` continua estável até a renomeação administrativa para `main` no mesmo SHA. Branches temporárias são permitidas durante trabalho ativo e removidas após integração comprovada, preferencialmente por exclusão automática após merge. Antes de eliminar refs antigas, concluir auditoria do histórico; verificar PR integrada com head idêntico e inexistência de PR aberta. Não apagar tags nem reescrever histórico. `gh-pages` somente após confirmar que Pages está desativado. Exigir PR e check Validação da aplicação em ambas; bloquear force push e exclusão, sem bypass rotineiro.
