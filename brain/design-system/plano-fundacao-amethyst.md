# Plano de implementação — fundação Amethyst Graphite

> Superpowers: execução em lote, testes primeiro, revisão e evidências antes de integração. Impeccable: modo Operate, craft-floor, contraste, foco e composição adaptativa.

**Objetivo:** entregar a fundação compartilhada para CASH-0032, CASH-0033 e CASH-0043, sem mudar regras financeiras.
**Arquitetura:** CSS semântico global, componentes standalone existentes e serviço de avisos compatível. Angular 22, Signals, CDK/Material, Tailwind; sem dependências novas.
**Especificação:** [DESIGN](../../DESIGN.md), [comunicação inteligente](comunicacao-inteligente.md).

## Sequência e contratos

### CASH-0032
- [ ] Teste primeiro: tokens de fundo #101317, navegação #16191f, superfície #191e24, borda #30343d, ação #a78bfa com texto #191226, foco #c4b5fd; contraste de texto principal/secundário e ação >= 4,5:1. Testar valores reais do CSS.
- [ ] Confirmar falha esperada antes de editar src/styles.css.
- [ ] Implementar tokens e aliases compatíveis, seleção, caret, numerais tabulares, foco, controles Material e raios 12/8px. Não alterar layout de telas individuais ainda.
- [ ] Executar teste e verificar build, lint e renderização.

### CASH-0033
- [ ] Estender tools/testes/executar-aplicacao.mjs: seis links acessíveis e dentro do viewport em 320,390,768,1440,2560,3440; desktop sidebar persistente; mobile navegação inferior; botão compactar/restaurar com aria-expanded, persistência local após reload, sem quebrar com localStorage indisponível.
- [ ] Confirmar falha antes de alterar header/shell.
- [ ] Modificar src/app/core/layout/header/header.component.ts e .html, shell/shell.component.ts e .html e src/styles.css. Preservar seis rotas, rótulos usados pelo smoke e skip link. Usar SVG de traço consistente, texto acessível mesmo oculto, barra inferior com safe-area e espaço reservado no conteúdo. Em 320px, evitar quebra arbitrária: rótulos curtos visíveis e nomes completos acessíveis. Não criar nav duplicada.
- [ ] Testar navegação, foco, preferência local, layout e screenshots. Sem ação fictícia.

### CASH-0043
- [ ] Testar avisos repetidos, fila limitada, remoção, expiração, persistência de erro, limpeza de timers e compatibilidade mostrar/sucesso/erro/info. Testar leitor de tela e ausência de sucesso antes de confirmação de escrita.
- [ ] Confirmar falha esperada.
- [ ] Evoluir src/app/core/services/servico-de-avisos.service.ts e shell/shell.component.html, mantendo chamadas existentes. Diferenciar aviso de erro persistente de sucesso transitório; botão fechar acessível; não roubar foco. Limitar fila e deduplicar sem ocultar erros críticos. Novos textos específicos nas telas ficam nas tarefas de cada fluxo.
- [ ] Rodar testes de comportamento, lint, typecheck, build e smoke.

## Revisão
Atenção a indisponibilidade de storage, zoom, palavras longas, navegação com teclado e avisos simultâneos. Usar CI de lote para verificação completa, não declarar execução local inexistente. Inspecionar screenshots mobile/desktop/ultrawide em conjunto; corrigir defeitos antes de integrar. Sem deploy. 
