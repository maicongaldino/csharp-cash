# Frontend

Angular 22 standalone, rotas lazy por feature, OnPush, Signals/computed, Reactive Forms e ControlValueAccessor. Use estado local quando restrito à página; serviços para responsabilidades compartilhadas. Evitar estado duplicado, abstrações especulativas e conversões indiscriminadas de APIs estáveis. TypeScript estrito e Angular template checking; resolver erros em vez de suprimi-los.

ApexCharts é integrado por adaptador local, sem ng-apexcharts, Material ou CDK na árvore ativa. Respeitar o ciclo de vida do gráfico, SSR não é usado. Build @angular/build com esbuild/Vite, Tailwind CSS e PWA. `angular.json` lista as folhas globais em ordem; manter tokens e regras transversais globais e mover estilos exclusivos para componentes somente com equivalência visual comprovada. Não mudar ordem da cascata ou escopo sem revisão.

Componentes genéricos no design system; componentes funcionais reutilizados em shared; exclusivos em sua feature. A nomenclatura dos services usa sufixo Service com nomes naturais em português. Formatação central em `.prettierrc.json`. Ver [nomenclatura](../padroes/nomenclatura.md), [componentes](../design-system/componentes.md), [testes](../infraestrutura/desenvolvimento-local/testes.md). Registro anterior: [snapshot](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/brain/arquitetura/frontend.md).
