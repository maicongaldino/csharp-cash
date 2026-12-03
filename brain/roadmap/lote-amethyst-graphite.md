# Lote Amethyst Graphite — CASH-0032 a CASH-0041

## Contrato de execução

- Base: develop após PR #21; conferir HEAD atual, dependências, regras e trabalho existente antes de iniciar.
- Uma branch de implementação: `feature/lote-amethyst-graphite`; uma PR para develop, inicialmente draft; commits Gitmoji coesos por tarefa ou incremento, com trailer Refs: CASH-XXXX.
- Ordem: [CASH-0032](../tarefas/CASH-0032.md) → [CASH-0033](../tarefas/CASH-0033.md) → [CASH-0034](../tarefas/CASH-0034.md) → [CASH-0035](../tarefas/CASH-0035.md) → [CASH-0036](../tarefas/CASH-0036.md) → [CASH-0037](../tarefas/CASH-0037.md) → [CASH-0038](../tarefas/CASH-0038.md) → [CASH-0039](../tarefas/CASH-0039.md) → [CASH-0040](../tarefas/CASH-0040.md) → [CASH-0041](../tarefas/CASH-0041.md).
- Executar continuamente após comando explícito do proprietário. Não pedir autorização a cada tarefa; parar apenas por bloqueio real, mudança de escopo, operação destrutiva, publicação ou decisão de produto não autorizada.
- Validar incrementalmente os arquivos afetados. Ao final, executar CI integral, revisar todos os diffs e resolver falhas sem flexibilizar gates. Uma PR e squash por lote; preservar branch protegida e histórico. Não integrar com checks pendentes ou falhando.
- Registrar em cada tarefa escopo, arquivos, commits, testes realmente executados, limitações, evidências e próximo passo. Estado implementada não significa integrada; homologação humana é independente.
- Não iniciar CASH-0030 nem publicar em Pages/LinkedIn, não alterar master, não criar backend ou dependências pagas.

## Comando de início

> Execute em lote da CASH-0032 até a CASH-0041, inclusive, seguindo AGENTS.md, o Brain e DESIGN.md. Crie uma única branch a partir de develop e uma única PR. Faça todas as implementações, revisões e testes, atualize as tarefas e avance automaticamente. Corrija falhas e integre em develop por squash somente após CI integral verde e revisão consolidada. Não publique nem inicie tarefas fora do lote. Se houver bloqueio real, registre exatamente o que falta e o próximo passo.

## Evidências

Usar dados fictícios em ambiente isolado, imagens renderizadas da interface real e não mockups no README. Ver [especificação](../design-system/amethyst-graphite.md), [padrões Git](../padroes/git.md) e [CI/CD](../infraestrutura/ci-cd.md). Não substituir auditoria de acessibilidade ou homologação por imagens. A PR de documentação não é a PR de implementação.
