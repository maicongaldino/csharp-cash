# Pendências

## Estado vigente — 2026-12-14

A v1.1.0 está publicada ([release](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.0), [execução 49404377348](https://github.com/maicongaldino/csharp-cash/actions/runs/49404377348)). Não reabrir migração Dexie, Pages ou itens de preparação anteriores como se estivessem pendentes. Evidências e decisões da época estão no [aceite da v1](infraestrutura/aceite-v1.md) e [snapshot histórico](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/brain/PENDENCIAS.md).

- [x] Concluir lote estrutural [CASH-0074](tarefas/CASH-0074.md). [PR #62](https://github.com/maicongaldino/csharp-cash/pull/62) integrada em `a0621ab` e homologada.
- [x] Validar o piloto de estilos locais: [PR #63](https://github.com/maicongaldino/csharp-cash/pull/63) integrada em `e14e341` e homologada.
- [x] Migração CSS moderno + Tailwind 4.3.5 homologada em `a63cb96` conforme [CASH-0080](tarefas/CASH-0080.md).
- [x] PR #65 do lote [CASH-0085](tarefas/CASH-0085.md) integrada em `4bd6f17`; CD homologado. Verificações complementares continuam abaixo.
- [x] [CASH-0086–0091](roadmap/lote-inteligencia-financeira.md): implementação, CI e homologação do lote; verificações complementares permanecem abaixo.
- [ ] Verificações complementares adiadas pelo proprietário: Safari macOS/iOS, Firefox/Edge, PWA instalada e reabertura offline no iPhone, leitor de tela/contraste e desempenho/memória em aparelho físico. Registrar evidências reais; não declarar aceite universal.
- [ ] Pasta física de backup: seleção/recusa/revogação de acesso e retenção de cinco cópias verificadas. Testes simulados não substituem hardware real.
- [x] Reconciliar PRs Dependabot #44 e #45 na master e revisar #58–#61 em develop. [Registro e decisões](tarefas/CASH-0084.md#reconciliação-do-dependabot--2026-12-11).
- [x] Reconciliação de ancestralidade da master e develop (PR #69, CD 49394385896) e ensaio operacional de atualização/recuperação v5/v6 reportado pelo proprietário.
- [x] Preparar, homologar e publicar v1.1.0: PRs #70/#71, CD 49400540924, execução 49404377348, master `30f7462`, tag e release públicas. [Registro](infraestrutura/publicacao.md).
- [ ] [CASH-0093](tarefas/CASH-0093.md): simplificação da publicação e governança de release, Gitflow simplificado aprovado, implementação em andamento; sem staging ou publicação de produção neste lote.
- [x] [CASH-0092](tarefas/CASH-0092.md): PR #67 integrada e homologada; verificações complementares manuais preservadas.
