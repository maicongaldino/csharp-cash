# Navegação adaptativa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a navegação superior premium com Dock opcional, busca por lupa e tema no perfil, preservando o menu inferior mobile.

**Architecture:** Manter shell, header, roteamento e design tokens existentes. Extrair preferência de navegação desktop para serviço de UI compartilhado entre shell/header e Configurações. Encapsular busca e perfil como popovers não modais com controle de foco; preservar diálogo de notificações.

**Tech Stack:** Angular 22 standalone, signals, Router, CSS, CDK se necessário, testes Node e Chrome existentes.

**Spec:** [Navegação adaptativa](../specs/2026-12-06-navegacao-desktop-design.md).

## Global Constraints
- Sem dependências novas, any, alterações de dados financeiros, publicação de produção ou merge antes dos checks.
- Preservar seis rotas, mobile abaixo de 768px, temas, notificações, footer, PWA, dados locais.
- Sem quebra de linha/overflow do cabeçalho; 320–3440px, zoom 200%, movimento reduzido.
- Gitmoji, branch do lote, Brain atualizado com evidências reais.

## Review Focus
- Preferência inválida/armazenamento indisponível → Superior e sessão funcional.
- Desktop estreito/zoom → ações e marca não quebram e todos os destinos continuam alcançáveis.
- Dock e footer/dialogs → conteúdo final e foco não encobertos, popover não entra em conflito.
- Busca vazia/sem resultados/teclas repetidas → não navegar indevidamente; foco restaurado.
- Alternância de tema e estilo → sem perda de rota nem de dados; mobile permanece igual.

## Task 1 — Preferência de navegação e composição desktop (CASH-0033)
**Files:** criar `src/app/core/services/navegacao-desktop.service.ts`; alterar `src/app/core/layout/header/header.component.{ts,html}`, `src/app/core/layout/shell/shell.component.{ts,html}`, `src/app/features/configuracoes/pages/configuracoes.page.component.{ts,html}`, `src/styles.css`, `tools/testes/executar-aplicacao.mjs`.
**Interfaces:** `type EstiloNavegacaoDesktop = 'superior' | 'dock'`; `NavegacaoDesktopService.estilo` signal readonly; `alterar(estilo: EstiloNavegacaoDesktop): void`. Chave exclusiva de UI: `csharp-cash-ui-navegacao-desktop`. Shell reflete preferência em atributo `data-navegacao-desktop`.

- [ ] Escrever primeiro cenários de Chrome no smoke existente: ausência de chave resulta em superior; selecionar Dock em Aparência e recarregar mantém Dock; valor inválido volta ao padrão; desktop sem botão .cash-sidebar-controle; em 390px menu inferior mantém seis links independente da preferência.
- [ ] Executar smoke contra baseline e observar falha esperada do contrato novo. Não flexibilizar asserções antigas sem substituir por cobertura equivalente.
- [ ] Implementar serviço, controles em Aparência e composição de navegação usando um único conjunto de links; retirar persistência da sidebar do caminho ativo sem apagar dados legados.
- [ ] Implementar grid/flex de três zonas sem wrap; compactar rótulos conforme espaço disponível, preservando nomes acessíveis e tooltips; Dock reserva espaço vertical e não compete com footer ou toast. Preservar layout mobile existente.
- [ ] Testar geometria real do cabeçalho (marca, destinos, ações dentro da viewport e alinhados verticalmente), nav ativa, ausência de overflow e footer não encoberto em ambos estilos; testar teclado e zoom. Registrar falhas e correções.

## Task 2 — Lupa e perfil não modais (CASH-0034/CASH-0040)
**Files:** header e shell acima, `src/app/core/layout/busca-navegacao.ts` (preservar algoritmo), `src/styles.css`, `tools/testes/executar-aplicacao.mjs`.
**Interfaces:** manter sinal de consulta/seleção e funções de busca existentes ou movê-las ao componente responsável; lupa `.cash-busca-abrir`, campo `#cash-busca-campo`, resultados `data-destino`; estado aberto via popover real e aria-expanded. Preservar `TemaService.alterar` e `.cash-notificacoes-abrir`.

- [ ] Escrever cenários de regressão: Ctrl/Cmd+K abre e foca campo, busca não está em :modal, digitar cartao encontra Carteira; setas/Enter navegam, Escape e clique fora fecham, foco retorna ao acionador quando apropriado; sem resultados e modal aberto não causam navegação; atalho não captura digitação em outros campos.
- [ ] Testar perfil: abrir, trocar tema via opção visível dentro do perfil e recarregar, verificar persistência; abrir/fechar busca e perfil alternadamente e abrir central sem sobreposições conflitantes.
- [ ] Executar contra baseline, observar falhas esperadas.
- [ ] Substituir showModal por popover não modal (API nativa ou CDK existente se necessário); usar semântica combobox/listbox e aria-activedescendant, ou padrão acessível equivalente; restaurar foco sem roubar foco do clique externo. Preservar central de notificações e comportamento offline.
- [ ] Mover alternância de tema ao perfil local, mantendo copy de dados locais e acesso às configurações. Atualizar captura de temas e teste antigo que clica diretamente em .cash-tema-alternar; não manter controle independente apenas para passar testes.
- [ ] Executar testes específicos e preservar testes existentes de busca, notificações e PWA.

## Task 3 — Motion, revisão e evidências (CASH-0042)
**Files:** `src/styles.css`, header/shell se necessário, `tools/testes/executar-aplicacao.mjs`, `DESIGN.md`, `brain/tarefas/CASH-0033.md`, `brain/tarefas/CASH-0034.md`, `brain/tarefas/CASH-0042.md`.
- [ ] Implementar indicador compartilhado que acompanha rota ativa com geometria medida e transformação, sem deslocar links; fallback instantâneo para movimento reduzido. Motion curto conforme spec. Verificar redimensionamento, rotas diretas, back/forward e trocas rápidas.
- [ ] Capturar ambos estilos e temas, desktop normal/ultrawide, tablet e mobile; abrir busca/perfil, conferir contraste e foco. Validar zoom 200%, paisagem móvel e preferências. Até duas rodadas de inspeção conforme Impeccable.
- [ ] Executar npm ci, npm run brain:check, npm run test:rules, npm run test:unit, npm run typecheck, npm run lint, npm run build, npm run test:smoke, npm run test:app, npm run test:pages e npm run build:ghpages; executar matriz raiz/subdiretório pelo pipeline existente. Conferir logs, artefatos e warnings.
- [ ] Registrar resultados reais, limitações e review do diff; preservar screenshots/README até obter evidências novas. Commit Gitmoji coeso e PR #22; não publicar produção.

## Situação de execução
Plano aprovado quanto à direção visual na conversa. O ambiente de chat não tem checkout executável e a tentativa de git ls-remote falhou por DNS. Impeccable launcher e navegador não executados; não houve red-green, build ou nova validação renderizada. Implementação e validação permanecem pendentes. Não marcar tarefas como concluídas.
