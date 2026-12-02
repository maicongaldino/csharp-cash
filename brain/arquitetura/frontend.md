# Frontend
Estrutura atual src/app/{core,features,shared,design-system}. Rotas lazy por feature, componentes standalone e Reactive Forms; componentes reutilizáveis com ControlValueAccessor. Dashboard usa OnPush e computed. Manter feature-first e fronteiras simples. Evitar estado duplicado e abstrações sem necessidade. Atualização de Angular depende de avaliação e baseline.

Integração de gráficos: motor ApexCharts 3.54.1 preservado; componente standalone recebe configuração tipada, controla ciclo de vida e serializa renderização/atualização. Features calculam opções a partir dos inputs e da analytics, sem timers, ViewChild do wrapper nem arrays pendentes. Migração de framework usa adaptador local em vez de ng-apexcharts preso a Angular 18. Revisão/CI em andamento.

Angular 22.3.2 aplicado no lote (0a1866e); migrations oficiais substituíram diretivas estruturais por @if/@for e preservaram a estratégia de detecção anterior com Eager explícito onde necessário. Não converter indiscriminadamente para OnPush: revisar inputs, estado e formulários antes. Tipagem estrita mantida; skipLibCheck temporário por ApexCharts legado. Diagnósticos de template de coalescência e encadeamento opcionais suprimidos pelas migrations devem ser revisados na CASH-0013. CI definitiva pendente.

Build moderno consolidado em @angular/build (application/dev-server), esbuild e Vite; sem Webpack. CI 46893623163 validou saída plana, PWA e subdiretório. OnPush integral sem exceções de lint; usar computed apenas com dependências reativas.
