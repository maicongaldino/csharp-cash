# configuracoes

## Estado observado
Intervalo e modo de backup, seleção de arquivo, exportação e restauração.

## Aceite de evolução
Preservar comportamento existente; mapear regras e estados antes de alterar, testar regressões com dados fictícios e documentar limitações. Requisitos novos dependem de aprovação. Consultar [qualidade UX/UI](../../design-system/qualidade-ux-ui.md).

## Mudança aprovada
Backup/restauração exclusivamente .db, estados de permissão e sucesso real, recuperação segura e mensagens de banco bloqueado. Remover controles de backup JSON. Ver [ADR-0002](../../decisoes/ADR-0002.md). Implementação pendente.
