# Git
master é estável; develop é integração; gh-pages é publicação. Preservar as três. Tarefas numeradas: feature/CASH-XXXX, bugfix/CASH-XXXX, refactor/CASH-XXXX; hotfix parte de master e retorna a develop. Ajustes rápidos autorizados podem ter descrição. PR para develop com squash após revisão e checks aplicáveis; master somente por PR autorizado. Sem force push. Remover branches temporárias somente após confirmar integração e ausência de trabalho pendente.
Commits: Gitmoji + tipo(escopo): descrição no infinitivo, título até 72 caracteres. Corpo para alterações relevantes (obrigatório para tipos diferentes de docs/style), trailer Refs: CASH-XXXX correspondente à branch. Hooks e proteção ainda não configurados; tarefa CASH-0002.
Exemplo: 🐛 fix(persistencia): corrigir hidratação dos dados
