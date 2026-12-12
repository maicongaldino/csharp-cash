# Inteligência financeira — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans ou superpowers:subagent-driven-development. Executar em lote, com TDD, sem CI intermediário desnecessário.

**Objetivo:** evoluir planejamento, análise e insights com uma interface viva.
**Arquitetura:** Angular Signals/OnPush; cálculos puros compartilhados, armazenamento SQLite WASM/OPFS, ApexCharts, CSS moderno e MovimentoService existentes.
**Spec:** [design aprovado](../specs/2026-12-12-inteligencia-financeira-design.md).
**Restrições:** centavos inteiros, backup CASHBKP1, sem backend, sem telemetria, sem dependências adicionais, privacidade global, uma PR para develop; produção somente com autorização.

## Incremento 1 — CASH-0086, motor de projeção
- [ ] Criar tests/objetivo-financeiro.test.ts, com casos previstos na spec: 40/20/14/10/8 meses, aporte de R$833,34, progresso real, sem meta, sem aporte, excedente, dados inválidos e prazo extremo.
- [ ] Executar teste RED; usar npm run test:unit no checkout completo. Registrar limitações se execução isolada.
- [ ] Criar src/app/shared/utils/objetivo-financeiro.util.ts: calcularProjecaoObjetivo(rendaMensal: number, objetivo: number, guardado: number, percentual: number): ProjecaoObjetivo; retorno estado (sem-objetivo, sem-aporte, alcancado ou projetavel), restante, aporteMensal, progresso, meses number|null. calcularAporteParaPrazo(objetivo: number, guardado: number, meses: number): number. Reutilizar monetario.util; divisão inteira com teto via BigInt, progresso apenas do saldo informado.
- [ ] Executar GREEN; tipagem, revisão e commit coeso.

## Incremento 2 — CASH-0086, persistência e UI
- [ ] Testes de migration v5→v6, rollback, restauração, configuração sem alteração, nome vazio/Unicode/inválido. Revisar todos os consumidores de ConfigUsuario, fixtures e validação da restauração.
- [ ] Adicionar nomeObjetivoFinanceiro em shared/models/config-usuario.model.ts, core/services/config.service.ts, preparar-alteracao-configuracao.ts, core/repositories/configuracao.repository.ts e migration-0006.ts, migrations.ts. SQL parametrizado, trim e limites coerentes.
- [ ] Testar e implementar formulário e interface em features/planejamento/forms/planejamento.form.ts e pages/planejamento.page.component.{ts,html}; separar simulação de persistência. Compartilhar card/projeção no Dashboard via componente em shared/components quando necessário. Preservar autosave, proteção de saída e privacidade.
- [ ] Verificar jornadas reais, movimento reduzido, temas, backup, reload e estados vazios.

## Incrementos seguintes
- [ ] CASH-0087: testes de agregação/recorte em tests/analise-transacoes.test.ts; evoluir shared/utils/analise-transacoes.util.ts, features/dashboard/pages e features/transacoes/pages, componentes Apex compartilhados; seleção por teclado, CSV, heatmap e comparação equivalente.
- [ ] CASH-0088: testar competência, vigência, deduplicação de fixos e renda planejada; novos indicadores em funções puras; não inventar faturas nem histórico de metas.
- [ ] CASH-0089: tests/insights.test.ts; core/services/insights-financeiros.ts e insights.service.ts; reutilizar agregações e preservar avisos; validar privacidade e prioridade.
- [ ] CASH-0090: consultar Impeccable craft-floor/animate; refinar movimento em cada incremento; capturar completo/reduzido, desktop/mobile, temas e interação rápida. Sem sucesso antes da persistência.
- [ ] CASH-0091: revisão integral, 100 mil transações, comparação visual, backup/rollback, acessibilidade manual, npm run format:check, typecheck, lint, test:rules, brain:check, test:unit, test:app, build, test:smoke, test:publicacao e demais gates reais. Uma PR após lote, CI final, squash e homologação somente com evidências.

## Focos de revisão
Sem meta vs conquista; aporte abaixo de um centavo; prazo enorme sem séries gigantes; restauração e autosave concorrentes; privacidade em gráficos/insights; mês incompleto vs completo; animações interrompidas. Registrar decisões e resultados nas tarefas, sem marcar concluídas com validação parcial.
