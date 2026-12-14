# Pendências

## Estado vigente — 2026-12-12

A v1.0.0 está publicada. Não reabrir migração Dexie, Pages ou itens de preparação anteriores como se estivessem pendentes. Evidências e decisões da época estão no [aceite da v1](infraestrutura/aceite-v1.md) e [snapshot histórico](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/brain/PENDENCIAS.md).

- [x] Concluir lote estrutural [CASH-0074](tarefas/CASH-0074.md). [PR #62](https://github.com/maicongaldino/csharp-cash/pull/62) integrada em `a0621ab` e homologada.
- [x] Validar o piloto de estilos locais: [PR #63](https://github.com/maicongaldino/csharp-cash/pull/63) integrada em `e14e341` e homologada.
- [x] Migração CSS moderno + Tailwind 4.3.5 homologada em `a63cb96` conforme [CASH-0080](tarefas/CASH-0080.md).
- [x] PR #65 do lote [CASH-0085](tarefas/CASH-0085.md) integrada em `4bd6f17`; CD homologado. Verificações complementares continuam abaixo.
- [ ] [CASH-0086–0091](roadmap/lote-inteligencia-financeira.md): implementação, auditoria e CI final da inteligência financeira.
- [ ] Verificações complementares adiadas pelo proprietário: Safari macOS/iOS, Firefox/Edge, PWA instalada e reabertura offline no iPhone, leitor de tela/contraste e desempenho/memória em aparelho físico. Registrar evidências reais; não declarar aceite universal.
- [ ] Pasta física de backup: seleção/recusa/revogação de acesso e retenção de cinco cópias verificadas. Testes simulados não substituem hardware real.
- [x] Reconciliar PRs Dependabot #44 e #45 na master e revisar #58–#61 em develop. [Registro e decisões](tarefas/CASH-0084.md#reconciliação-do-dependabot--2026-12-11).
- [ ] Após lote homologado, decidir preparação da próxima versão SemVer e promoção; não sobrescrever v1.0.0.
- [ ] [CASH-0092](tarefas/CASH-0092.md): validar navegação unificada com ícones em homologação antes da próxima release.
