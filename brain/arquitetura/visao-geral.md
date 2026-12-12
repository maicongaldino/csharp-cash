# Visão geral
Estado observado na branch master, commit cd68aa59: Angular 18.2, Signals, Tailwind, CDK/Material nas dependências, ApexCharts, Dexie e service worker. Aplicação estática sem API. Fluxo atual: componentes → serviços de domínio/estado → AppStateService → Dexie, localStorage e arquivo opcional. Riscos e evolução em [persistência](persistencia.md). Não confundir dependências instaladas com uso validado.

Arquitetura alvo aprovada: Services → Repositories → Worker → SQLite WASM/OPFS, backup .db. Ainda não implementada. Ver [persistência](persistencia.md).
