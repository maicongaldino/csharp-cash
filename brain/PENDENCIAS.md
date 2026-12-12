# Pendências

## Estado vigente — 2026-12-11

A v1.0.0 está publicada. Não reabrir migração Dexie, Pages ou itens de preparação anteriores como se estivessem pendentes. Evidências e decisões da época estão no [aceite da v1](infraestrutura/aceite-v1.md) e [snapshot histórico](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/brain/PENDENCIAS.md).

- [ ] Concluir lote estrutural [CASH-0074](tarefas/CASH-0074.md), incluindo inventário, formatação real, revisão, testes, CI e homologação. Não publicar produção sem autorização específica.
- [ ] Verificações complementares adiadas pelo proprietário: Safari macOS/iOS, Firefox/Edge, PWA instalada e reabertura offline no iPhone, leitor de tela/contraste e desempenho/memória em aparelho físico. Registrar evidências reais; não declarar aceite universal.
- [ ] Pasta física de backup: seleção/recusa/revogação de acesso e retenção de cinco cópias verificadas. Testes simulados não substituem hardware real.
- [ ] Reconciliar PRs Dependabot #44 e #45 e alertas ativos na nova master, revisar propostas de versão #58–#61 e remover branches comprovadamente obsoletas. O conector não permite ler detalhes dos alertas nem excluir refs; não descartar alertas ativos.
- [ ] Após lote homologado, decidir preparação da próxima versão SemVer e promoção; não sobrescrever v1.0.0.
