# gastos-fixos

## Estado observado
Despesas recorrentes, vigência e pagamento associado a transação.

## Aceite de evolução
Preservar comportamento existente; mapear regras e estados antes de alterar, testar regressões com dados fictícios e documentar limitações. Requisitos novos dependem de aprovação. Consultar [qualidade UX/UI](../../design-system/qualidade-ux-ui.md).

## Vigência e encerramento — revisão solicitada

O modelo observado já contém `vigenteAte?: string` e o serviço inclui competências até YYYY-MM inclusive. Expor opção sem término/com término, seleção direta de mês e ano e estado derivado encerrado após o último vencimento local. A competência final continua consultável e elegível a registro de pagamento quando ainda pendente; não remover registros nem transações, não criar lançamentos automaticamente. A partir da competência seguinte, não entra em previsões nem permite registrar uma nova parcela inexistente. Distinguir vigência e situação do pagamento: encerrado não significa pago. Filtro de encerrados e consulta por competência devem manter o histórico. Não persistir flag redundante nem introduzir migration sem evidência de necessidade. Ver [CASH-0037](../../tarefas/CASH-0037.md) e [contrato](../../design-system/interacoes-adaptativas.md).
