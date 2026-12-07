# Git
master é estável; develop é integração e origem de homologação Cloudflare. Preservar ambas; a branch gh-pages é somente histórica e não participa da publicação. Tarefas numeradas: feature/CASH-XXXX, bugfix/CASH-XXXX, refactor/CASH-XXXX; hotfix parte de master e retorna a develop. Ajustes rápidos autorizados podem ter descrição. PR para develop com squash após revisão e checks aplicáveis; master somente por PR autorizado. Sem force push. Remover branches temporárias somente após confirmar integração e ausência de trabalho pendente.
Commits: Gitmoji + tipo(escopo): descrição no infinitivo, título até 72 caracteres. Corpo para alterações relevantes (obrigatório para tipos diferentes de docs/style), trailer Refs: CASH-XXXX correspondente à branch. Hook commit-msg versionado na CASH-0002. Proteção remota ainda pendente de configuração administrativa.
Exemplo: 🐛 fix(persistencia): corrigir hidratação dos dados

## Ferramentas locais

Execute `npm run git:hooks` em cada clone para ativar o hook versionado. O instalador não substitui outro core.hooksPath configurado. Execute `npm run test:rules` para testar a validação. Node nativo, sem novas dependências; versão do ambiente Angular será confirmada na CASH-0003.

O hook confere prefixo de emoji, tipo, escopo, comprimento, separação do corpo, corpo obrigatório e referência correspondente à branch numerada. Não valida catálogo oficial completo de Gitmoji nem infinitivo semanticamente: revisar ambos no diff/PR. Hooks locais podem ser contornados e não substituem CI. Lint e formatação de arquivos staged serão avaliados após o baseline para não bloquear mudanças por falhas preexistentes. A configuração de proteção, squash e exclusão automática de branches no GitHub depende de acesso administrativo; preservar master e develop; não excluir branches históricas ou com trabalho pendente sem autorização.
