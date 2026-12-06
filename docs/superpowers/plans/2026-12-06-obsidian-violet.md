# Obsidian Violet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Aplicar a identidade Obsidian Violet aprovada, reduzindo a saturação global sem regressões.

**Architecture:** Remapear tokens semânticos existentes em src/styles.css; eliminar usos cromáticos decorativos divergentes nos consumidores. Manter TemaService e navegação, sem alterar persistência financeira.

**Tech Stack:** Angular 22, CSS, Tailwind, Angular Material, ApexCharts, testes Node e Chrome existentes.

**Spec:** [Obsidian Violet](../../../brain/design-system/obsidian-violet.md).

## Global Constraints
- Preservar layouts, navegação superior/Dock/mobile, tema persistido, animações funcionais, PWA, regras financeiras e personalização de cartões.
- Sem novas dependências, any, fontes externas, publicação de produção ou merge antes de checks e homologação.
- Gitmoji, branch refactor/CASH-0048, uma PR para develop.

## Review Focus
- Cores hardcoded/aliases antigos não devem reintroduzir fundos violetas.
- Foco, seleção e controles devem continuar distinguíveis em ambos temas.
- Gráficos não podem trocar significado ou perder legenda/contraste.
- Tema alternado em execução, reload e offline preservam preferência e conteúdo.
- Cabeçalho/Dock, overlays e mobile não podem mudar geometria nem encobrir dados.

## Task 1 — Tokens e contraste
**Files:** src/styles.css; tests/tema.test.mjs; src/app/core/services/tema.service.ts (inspecionar, preservar contrato).
- [ ] Escrever teste de contrato para os dez pares de tokens aprovados da especificação e contraste dos pares de texto/ação/foco nos dois temas; usar o teste de tema existente e função de luminância WCAG.
- [ ] Executar teste específico, observar falha no tema atual.
- [ ] Remapear tokens raiz/claro, aliases e Material; preservar nomes e seleção de tema. Aplicar elevação e bordas complementares com contraste medido.
- [ ] Executar testes de tema, verificar ausência de regressões.

## Task 2 — Revisão sistêmica de superfícies e gráficos
**Files:** src/styles.css; src/app/core/utils/graficos.util.ts; componentes grafico-apex, grafico-donut-apex, grafico-fluxo-diario-apex e grafico-saldo-acumulado-apex sob src/app/features/dashboard/components; consumidores identificados na busca por hex, rgb, purple, pink e violet; public/manifest.webmanifest e src/assets/favicon.svg quando pertinente.
- [ ] Inventariar valores antigos em CSS, HTML, SVG, gráficos e PWA; distinguir cor decorativa de cor semântica/personalizada. Capturar baseline em ambos temas com dados fictícios.
- [ ] Adicionar asserções Chrome em tools/testes/executar-aplicacao.mjs de cores computadas dos painéis, seleção, botões, popover e tema persistido, com os valores da especificação; observar falha antes da alteração correspondente.
- [ ] Aplicar Impeccable colorize/quieter com tokens; remover preenchimentos decorativos antigos, manter seleção e ações violetas, rosa pontual, cores semânticas e de cartão. Atualizar gráficos e chrome PWA quando pertinente. Não mexer em composição.
- [ ] Executar testes específicos, alternar tema e conferir legenda, foco, estados e geometria existentes.

## Task 3 — Auditoria e integração
**Files:** tools/testes/executar-aplicacao.mjs, brain/tarefas/CASH-0048.md, DESIGN.md, documentação e imagens README somente se houver novas capturas verificadas.
- [ ] Usar Impeccable audit/polish: seis rotas em 390/1440/3440px nos dois temas, menu superior/Dock, busca/perfil, formulários, calendário e feedbacks. Validar contraste computado e estados por texto/ícone. Matriz completa 320–3440px, zoom 200%, paisagem, offline/reload. Até duas rodadas de inspeção e correção.
- [ ] Executar npm ci e checks vigentes: brain:check, test:rules, test:unit, typecheck, lint, build, test:smoke, test:app, test:pages, build:ghpages; verificar CI e artefatos. Evitar builds completos repetitivos.
- [ ] Fazer code review do incremento e corrigir achados; registrar comandos, resultados reais, evidências e limitações em CASH-0048. Commit Gitmoji com Refs: CASH-0048; push na branch e PR para develop.
- [ ] Disponibilizar homologação pelo fluxo existente quando validada; aguardar homologação visual do proprietário antes do merge. Produção fora de escopo.

## Continuidade
Direção aprovada. Checkout local do chat indisponível por DNS; launcher e detector do Impeccable e auditoria renderizada não executados. Especificação/planejamento apenas; código e testes pendentes. Usar Codex com workspace funcional.
