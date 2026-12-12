# Visão geral

A v1.0.0 usa Angular 22.3.2 standalone, Signals, rotas lazy por feature, Reactive Forms, Tailwind CSS, design system próprio, ApexCharts e service worker. A aplicação é exclusivamente frontend, local-first e offline-first; não há backend, autenticação ou sincronização remota. Cloudflare Workers Static Assets é o único destino de publicação.

## Fronteiras

- `src/app/features`: páginas, componentes exclusivos, formulários e composição de cada funcionalidade. Não importar outra feature diretamente; compartilhar apenas o necessário.
- `src/app/design-system`: componentes genéricos de interface, contratos tipados e acessibilidade; pode consumir preferências de UI do core, não regras financeiras ou features.
- `src/app/shared`: modelos, validações, aritmética monetária e componentes funcionais reutilizados. Funções puras não dependem de Angular ou SQLite. Não transformar shared em depósito de código específico de tela.
- `src/app/core`: composição global, estado, serviços, backup e infraestrutura de persistência; regras de negócio e dados não dependem de páginas.

Fluxo: interface → services → repositories → SQLiteClient → Worker → SQLite WASM/OPFS. Estado reativo reflete gravações confirmadas. Aritmética monetária pura deve ser compartilhada, sem dependência da camada de persistência. Não introduzir DDD completo, stores externos ou abstrações sem consumidor concreto.

Ver [frontend](frontend.md), [persistência](persistencia.md), [segurança](seguranca.md) e [ADR-0004](../decisoes/ADR-0004.md). A arquitetura legada anterior à migração encontra-se no [snapshot histórico](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/brain/arquitetura/visao-geral.md).
