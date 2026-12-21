# Project Brain — C#ASH

## Próxima evolução

Direção aprovada em 17/12/2026. [Plano full-stack e multiplataforma](roadmap/evolucao-full-stack-multiplataforma.md) com decisões, dependências e critérios. Primeiro lote exclusivo de [autocontenção do frontend](tarefas/CASH-0094.md). [Autenticação híbrida e proxy de mesma origem](decisoes/ADR-0010.md) aprovados. Lote A integrado na PR #85 em `a94407c`. Lote B integrado na PR #86 em `a2659ac`. [Operações financeiras](tarefas/CASH-0100.md) e [avisos](tarefas/CASH-0101.md) na [PR #87](https://github.com/maicongaldino/csharp-cash/pull/87). O lote B contou com [fundação .NET](tarefas/CASH-0098.md) e [contratos financeiros](tarefas/CASH-0099.md). Consulte os [comandos locais](infraestrutura/desenvolvimento-local/testes.md). A estratégia de [recuperação dos dados novos](decisoes/ADR-0009.md) ainda exige ensaio e aprovação.

## Estado vigente — 2026-12-17

**v1.1.2 publicada em 2026-12-17.** [Produção](https://csharp-cash.baseweb.workers.dev/), release [v1.1.2](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.2), master `95f2d30`, develop sincronizada `5af0034` (checkpoint de árvore `e34f0317159ed6aa7c42db7f7383da8f08c1c3ca`). CD de produção [50045693564](https://github.com/maicongaldino/csharp-cash/actions/runs/50045693564), CI de sincronização [50047337193](https://github.com/maicongaldino/csharp-cash/actions/runs/50047337193) e CD pós-sincronização [50069687889](https://github.com/maicongaldino/csharp-cash/actions/runs/50069687889) aprovados. [CASH-0093](tarefas/CASH-0093.md) consolidada; [guia operacional](infraestrutura/publicacao.md) vigente. Environments de homologação (develop e release/v*) e produção comprovados; flag temporária removida do código e do GitHub conforme confirmação do proprietário. Dois secrets legados removidos do GitHub; revogação Cloudflare pendente. Sem staging. Schema 6 em produção; não executar downgrade direto para v1.0.0. Novas features liberadas conforme roadmap e [Pendências](PENDENCIAS.md).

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
