# Persistência
Atual: ServicoDexie usa tabelas transacoes, fixos, cartoes, config, backup_config e backup_hist. AppStateService consolida Signals e grava snapshots; PersistenciaService mantém localStorage e arquivo opcional. Dexie é o banco existente, não necessariamente a escolha final.
Riscos estáticos a reproduzir: gravação local antes da hidratação; configurações isoladas ignoradas no teste de existência; clear/bulkAdd em cada snapshot; writes assíncronos sem tratamento; backup sem arquivo; validação superficial e restauração sem atualização do estado.
Direção proposta: fonte única de verdade, backup explícito, migração idempotente sem perda. [Spike SQLite](../tarefas/CASH-0031.md) precede decisão de banco. Preservar compatibilidade dos dados antigos; testar falhas, abas, reload e offline.

Investigação CASH-0031 integrada: recomendação técnica de preservar Dexie, sem migração. Evidências e limitações na [tarefa](../tarefas/CASH-0031.md) e [ADR-0002](../decisoes/ADR-0002.md). Correções da CASH-0006 seguem no banco existente.
