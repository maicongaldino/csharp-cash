# Lote unificado Amethyst Graphite — CASH-0032 a CASH-0047

## Decisão

A PR #22 já possui implementação e 16 IDs originais. A PR #23 trouxe a proposta premium e reutilizou dez IDs com escopos distintos. Preservar IDs, código, histórico e testes da PR #22; incorporar requisitos premium nas tarefas correspondentes. Não entregar duas versões intermediárias. A [especificação premium](../design-system/amethyst-graphite.md) prevalece em composição, sem eliminar a [comunicação inteligente](../design-system/comunicacao-inteligente.md).

| ID histórico da proposta PR #23 | Destino canônico |
| --- | --- |
| CASH-0032 | [CASH-0032](../tarefas/CASH-0032.md) |
| CASH-0033 | [CASH-0033](../tarefas/CASH-0033.md), [CASH-0034](../tarefas/CASH-0034.md) |
| CASH-0034 | [CASH-0035](../tarefas/CASH-0035.md) |
| CASH-0035 | [CASH-0036](../tarefas/CASH-0036.md) |
| CASH-0036 | [CASH-0038](../tarefas/CASH-0038.md) |
| CASH-0037 | [CASH-0037](../tarefas/CASH-0037.md) |
| CASH-0038 | [CASH-0039](../tarefas/CASH-0039.md) |
| CASH-0039 | [CASH-0040](../tarefas/CASH-0040.md) |
| CASH-0040 | [CASH-0041](../tarefas/CASH-0041.md), [CASH-0042](../tarefas/CASH-0042.md) |
| CASH-0041 | [CASH-0042](../tarefas/CASH-0042.md) |

CASH-0043 a CASH-0047 mantêm feedback, insights, notificações, estados vazios e validação. Os IDs históricos da PR #23 não são tarefas adicionais.

## Execução contínua

Manter branch `feature/lote-amethyst-graphite` e PR #22. Ordem topológica sugerida: 0032, 0033, 0034, 0043, 0044, 0046, 0035, 0036, 0037, 0038, 0039, 0045, 0040, 0041, 0047, 0042. Conferir dependências reais antes de cada incremento. A sequência não é numérica porque o grafo existente prevalece. Revisar o que já está implementado, completar apenas lacunas e refinamentos definitivos, registrar evidências por tarefa. Usar Impeccable quando disponível; não simular auditoria. Testes incrementais e CI integral antes de squash. Sem publicação, alteração de master ou mudança financeira não autorizada.

## Comando de continuidade

> Continue o lote unificado CASH-0032 a CASH-0047 na PR #22 existente, seguindo a ordem de dependências e a especificação premium. Preserve funcionalidades e testes já implementados; não recrie o redesign anterior nem abra outra PR. Finalize refinamentos, valide, atualize Brain e screenshots reais, revise e integre somente após CI integral verde. Não publique.

## Nova revisão aprovada de escopo visual

Não encerrar o lote após CI antiga. A revisão solicitada pelo proprietário exige primeiro componentes compartilhados (CASH-0032/0041), calendário e overlays; depois listagens e vigência (0036/0037/0038), filtro compartilhado e gráficos fluidos do Dashboard (0035), refinamento de Planejamento/Configurações e estados vazios (0039/0040/0046), testes integrados (0047) e revisão visual (0042). Preservar IDs e funcionalidades anteriores; os novos requisitos estão no [contrato de interações adaptativas](../design-system/interacoes-adaptativas.md). Executar em lote na PR #22, sem branches por tela, sem publicar. Nenhuma tarefa se torna integrada por alteração documental.

## Refinamento visual adicional aprovado em 2026-12-05
Evolução Amethyst Midnight: [especificação e plano](../design-system/amethyst-midnight.md). Continua na PR #22. O último CI verde anterior é 2305fde; novos incrementos requerem validação. Não encerrar tarefas por existência de código.
