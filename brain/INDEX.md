# Project Brain — C#ASH

## Estado vigente — 2026-12-16

**v1.1.1 publicada em 2026-12-15.** [Produção](https://csharp-cash.baseweb.workers.dev/), [release v1.1.1](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.1), master `fb35c97`, develop sincronizada `84f9155` (checkpoint de árvore `cc0f65facb054d1c16684672684db9bfdd28a9af`). [CD de produção](https://github.com/maicongaldino/csharp-cash/actions/runs/49581619059), [CI da sincronização](https://github.com/maicongaldino/csharp-cash/actions/runs/49584807160) e [CD pós-sincronização](https://github.com/maicongaldino/csharp-cash/actions/runs/49596310045) aprovados. [CASH-0093](tarefas/CASH-0093.md) homologada e publicada; [guia operacional](infraestrutura/publicacao.md) vigente. GitHub Environment homologacao operacional (PR #79, develop `5962f5e`, CD 49953577437); dois secrets legados removidos do GitHub, revogação Cloudflare pendente. Retirada da flag de transição autorizada; manter variável no GitHub até próxima release concluída com YAML atualizado em master. Sem staging. Schema 6 em produção; não executar downgrade direto para v1.0.0. Verificações complementares e melhoria de Environment registradas em [Pendências](PENDENCIAS.md).

**Histórico — v1.0.0 publicada.** Produção: [C#ASH](https://csharp-cash.baseweb.workers.dev/), tag [v1.0.0](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.0.0), master `c7f48e9`. Na publicação da v1.0.0, develop era `a8dffe3` com árvore idêntica `d82d93bad8db82f62fa145c5c59255e94becf023`. CI de produção [48906404260](https://github.com/maicongaldino/csharp-cash/actions/runs/48906404260), homologação [48906397590](https://github.com/maicongaldino/csharp-cash/actions/runs/48906397590), CodeQL master [48907377906](https://github.com/maicongaldino/csharp-cash/actions/runs/48907377906), ensaio [48907691876](https://github.com/maicongaldino/csharp-cash/actions/runs/48907691876) e publicação [48908210870](https://github.com/maicongaldino/csharp-cash/actions/runs/48908210870) aprovados. Os 253 testes referem-se ao candidato da v1.0.0. A release contém ZIP, checksum e três capturas fictícias.

**Lote estrutural homologado:** [CASH-0074](tarefas/CASH-0074.md), PR #62 integrada em develop `a0621ab`, [CI final](https://github.com/maicongaldino/csharp-cash/actions/runs/48919899085) e [homologação](https://github.com/maicongaldino/csharp-cash/actions/runs/48920358853) aprovadas. Produção segue na v1.0.0.

**Continuidade:** PRs antigas do Dependabot reconciliadas conforme [CASH-0084](tarefas/CASH-0084.md#reconciliação-do-dependabot--2026-12-11). O piloto de estilos locais foi integrado e homologado em develop `e14e341` ([PR #63](https://github.com/maicongaldino/csharp-cash/pull/63)). CSS moderno e Tailwind 4.3.5 foram homologados em develop `a63cb96` ([PR #64](https://github.com/maicongaldino/csharp-cash/pull/64), [CI #315](https://github.com/maicongaldino/csharp-cash/actions/runs/48933735062), [CD #22](https://github.com/maicongaldino/csharp-cash/actions/runs/48934837589)). Decisão e limitações em [CASH-0080](tarefas/CASH-0080.md). Lote estrutural [CASH-0085](tarefas/CASH-0085.md): PR #65 integrada em `4bd6f17`, [CD de homologação aprovado](https://github.com/maicongaldino/csharp-cash/actions/runs/48977930149). Revisão manual/física não encerrada automaticamente.

**Histórico — preparação da v1.1.0 autorizada:** lote de inteligência financeira e navegação integrados (PRs #66 e #67); reconciliação de ancestralidade na PR #69, develop `3bbc95f7`, CD 49394385896 aprovado. Ensaio operacional v5/v6 reportado aprovado pelo proprietário; ver [compatibilidade e recuperação](infraestrutura/compatibilidade-e-rollback.md#ensaio-operacional-de-atualização-e-recuperação--2026-12-14). Preparação minor com manifesto, lock e changelog, sem modificar dependências ou código. Naquele checkpoint, produção ainda v1.0.0; CI/CD e promoção da candidata posteriormente concluídos. Correção para frente compatível com v6 em caso de incidente, sem downgrade direto.

**Lote concluído:** [CASH-0086](tarefas/CASH-0086.md) a [CASH-0091](tarefas/CASH-0091.md), [inteligência financeira](roadmap/lote-inteligencia-financeira.md). Consultar as [pendências](PENDENCIAS.md).

Aplicação Angular 22 standalone, Signals, SQLite WASM/OPFS em Worker, centavos inteiros, PWA offline-first, sem API/autenticação ou infraestrutura paga. Backup externo criptografado conforme [ADR-0004](decisoes/ADR-0004.md). Apenas master e develop são permanentes. Cloudflare Workers Static Assets é o único destino. Histórico de desenvolvimento anterior preservado no [snapshot de lançamento](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/brain/INDEX.md), nas tarefas e nos ADRs.

## Navegação

- [produto](produto/INDEX.md)
- [arquitetura](arquitetura/INDEX.md)
- [features](features/INDEX.md)
- [design-system](design-system/INDEX.md)
- [padroes](padroes/INDEX.md)
- [infraestrutura](infraestrutura/INDEX.md)
- [roadmap](roadmap/INDEX.md)
- [operacao](operacao/INDEX.md)
- [brainstorm](brainstorm/INDEX.md)
- [decisoes](decisoes/INDEX.md)
- [tarefas](tarefas/INDEX.md)
- [templates](templates/INDEX.md)
- [Glossário](GLOSSARIO.md)
- [Pendências](PENDENCIAS.md)
