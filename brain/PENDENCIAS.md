# Pendências

## Arquitetura de destino

- [ ] Executar o [plano por lotes](roadmap/evolucao-full-stack-multiplataforma.md): lotes A (PR #85), B (PR #86), C (PR #87), refatoração C# [CASH-0112](tarefas/CASH-0112.md) (PRs #88–#90), qualificações locais do lote D ([CASH-0102](tarefas/CASH-0102.md), [CASH-0104](tarefas/CASH-0104.md), PRs #91–#94) e retirada definitiva do SQLite Web em [CASH-0103](tarefas/CASH-0103.md) (PR #95) integrados. Em 21/12/2026 o proprietário aprovou a **Opção A (piloto econômico)** da [ADR-0009](decisoes/ADR-0009.md), autorizou o ambiente remoto de homologação (documentado em [operacao-backend-e-migrations.md](infraestrutura/operacao-backend-e-migrations.md)) e autorizou a retirada definitiva do SQLite Web. Em 22/12/2026 (PR #96 `7fb2223`, PR #98 `b3fbdf2` e PR #100 `0554808`), a homologação hospedada (`Supabase + Northflank + Cloudflare + Resend`, `$0/mês`) foi provisionada e validada de ponta a ponta (cadastro e recuperação por código OTP via `csharpcash.com.br` em [CASH-0113](tarefas/CASH-0113.md), login, revogação global em `privado.revogacoes`, PostgreSQL, SignalR tempo real entre abas, isolamento RLS, container 100% stateless com Data Protection cifrado em `privado.chaves_protecao_dados`, logs auditados sem vazamentos e latência p50 `49 ms` estático / `187 ms` API). Pendentes: promoção por digest/rollback hospedado em [CASH-0104](tarefas/CASH-0104.md), qualificação mobile em hardware real ([CASH-0105](tarefas/CASH-0105.md)) e autorização específica para produção. Dados reais e produção seguem bloqueados.

- [ ] Validar a integração da [autenticação híbrida](decisoes/ADR-0010.md) com a infraestrutura no lote D após o ensaio do [lote B](tarefas/CASH-0098.md); política de confiança offline no lote F. Provas e medições pendentes, sem impacto no lote A.

## Estado vigente — 2026-12-17

A v1.1.2 está publicada ([v1.1.2](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.2), CD [50045693564](https://github.com/maicongaldino/csharp-cash/actions/runs/50045693564)). Não reabrir migração Dexie, Pages ou itens de preparação anteriores como se estivessem pendentes. Evidências e decisões da época estão no [aceite da v1](infraestrutura/aceite-v1.md) e [snapshot histórico](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/brain/PENDENCIAS.md).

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
- [x] [CASH-0093](tarefas/CASH-0093.md): Gitflow simplificado homologado e publicado na v1.1.1; PRs #75, #76 e #77, CD de produção e retomada de homologação contínua comprovados.
- [x] GitHub Environment homologacao operacional em develop: PR #79, [CD 49953577437](https://github.com/maicongaldino/csharp-cash/actions/runs/49953577437), novo token e recibo verificados. Dois secrets legados removidos do GitHub pelo proprietário.
- [ ] Confirmar revogação somente dos tokens Cloudflare legados inequivocamente identificados. [Escopo](infraestrutura/publicacao.md#github-environment-de-homologação).
- [x] Retirada de CASH_FLUXO_RELEASE_V2: [PR #80](https://github.com/maicongaldino/csharp-cash/pull/80), release [v1.1.2](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.2), master e develop sem referência no workflow; exclusão administrativa confirmada pelo proprietário em 2026-12-17. [Registro](infraestrutura/publicacao.md#registro-da-v112--2026-12-17).
- [x] Environment de homologação em release/v* e abertura inicial automática da PR comprovados na v1.1.2: [49960939035](https://github.com/maicongaldino/csharp-cash/actions/runs/49960939035), [49961020384](https://github.com/maicongaldino/csharp-cash/actions/runs/49961020384), [PR #81](https://github.com/maicongaldino/csharp-cash/pull/81).
- [ ] Verificações complementares de entrega: ensaio controlado de retomada parcial e cenários negativos de produção sem risco para usuários, automação de hotfix; mediante autorização. Não são bloqueios do ciclo publicado.
- [x] [CASH-0092](tarefas/CASH-0092.md): PR #67 integrada e homologada; verificações complementares manuais preservadas.
