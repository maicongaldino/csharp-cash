# configuracoes

## Estado observado
Intervalo e modo de backup, seleção de arquivo, exportação e restauração.

## Aceite de evolução
Preservar comportamento existente; mapear regras e estados antes de alterar, testar regressões com dados fictícios e documentar limitações. Requisitos novos dependem de aprovação. Consultar [qualidade UX/UI](../../design-system/qualidade-ux-ui.md).

## Mudança aprovada
Backup/restauração exclusivamente .db, estados de permissão e sucesso real, recuperação segura e mensagens de banco bloqueado. Remover controles de backup JSON. Ver [ADR-0002](../../decisoes/ADR-0002.md). Implementação pendente.

## Aparência

Tema claro/escuro e preferência global de animações, independentes dos dados financeiros. Seguir o sistema é o padrão; Completas e Reduzidas permitem escolha explícita, aplicada imediatamente e persistida neste navegador. Ver [qualidade UX/UI](../../design-system/qualidade-ux-ui.md) e [CASH-0071](../../tarefas/CASH-0071.md). Validar configuração renderizada e persistência na CI do lote.

## Notificações

Nova seção Notificações concentra as preferências existentes de contas recorrentes, objetivos e comparação de gastos, reaproveitando o serviço e as chaves de armazenamento atuais. Lembretes de backup continuam na seção Backup, com atalho explícito. A central oferece atalho para essa seção, sem formulário expansível. Testar alteração, persistência, navegação offline e modo de privacidade.
