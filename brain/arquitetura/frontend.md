# Frontend
Estrutura atual src/app/{core,features,shared,design-system}. Rotas lazy por feature, componentes standalone e Reactive Forms; componentes reutilizáveis com ControlValueAccessor. Dashboard usa OnPush e computed. Manter feature-first e fronteiras simples. Evitar estado duplicado e abstrações sem necessidade. Atualização de Angular depende de avaliação e baseline.

Integração de gráficos: motor ApexCharts 3.54.1 preservado; componente standalone recebe configuração tipada, controla ciclo de vida e serializa renderização/atualização. Features calculam opções a partir dos inputs e da analytics, sem timers, ViewChild do wrapper nem arrays pendentes. Migração de framework usa adaptador local em vez de ng-apexcharts preso a Angular 18. Revisão/CI em andamento.
