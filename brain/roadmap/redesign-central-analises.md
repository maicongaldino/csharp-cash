# Redesign aprovado da central de análises

Autorização do proprietário em 2026-12-13: reproduzir as cinco referências da conversa (desktop evolução, mobile Gastos, distribuição proporcional, saldo com zero e estado de uma categoria), preservando Obsidian Violet e os dados. Este plano detalha CASH-0087, CASH-0090 e CASH-0091 na PR #66; não abre tarefa concorrente nem publica produção.

## Contrato

Modo Operate: título, período e filtros estáveis, três grupos (Visão geral, Gastos, Tendências), uma página de análise ativa, seletor direto, setas, pontos e posição. Desktop com gráfico protagonista e complemento; mobile com uma superfície, fluxo vertical interno quando necessário, toque lateral opcional e nenhum movimento automático. Gráfico e resumo usam tokens vigentes; nada de imagens de gráficos ou dados reais no repositório. Estado vazio e uma categoria/um registro são representações próprias, sem inventar valores. Manter alternativa textual, escopo de filtros, origem/forma de pagamento, saldo registrado não bancário e lacunas. Não duplicar Planejamento, não alterar banco, storage financeiro ou navegação global.

## Implementação em lote

1. CentralAnalisesComponent compartilhada em design-system: grupos/páginas tipados, saída de seleção, setas sem circular, foco preservado, gesto horizontal apenas por toque, sem capturar rolagem vertical. Teste de limites e gesto puro; jornada Chrome verifica controles reais.
2. Dashboard: Visão geral (evolução, saldo), Gastos (categorias, frequência, composição), Tendências (comparação, intensidade). Reutilizar ApexCharts e painéis. Resumo de receitas registradas, despesas, saldo; selecionar meses e categorias com filtros existentes.
3. Transações: reutilizar central e conteúdo de tendências; páginas de categorias, pagamentos, evolução, comparação e intensidade. Preservar modo Lista/Gráficos/Combinado, seleção e CSV.
4. Melhorar visual dos gráficos (zero no saldo, série isolada, donut proporcional e fallback), espaçamentos, estados, transições curtas pelo MovimentoService/data-movimento. Sem dependências novas.
5. Ajustar jornadas de navegação para ativar cada página antes de validar, manter matriz de 144, testar todas as análises, ambos os temas, dados mínimos/históricos, offline, alternativas e foco. Formatar com Prettier fixado e executar CI completo ao final. Revisão visual comparativa, zoom 200%, toque físico e leitores de tela antes do aceite.

## Evidência e limitações

Base `92fdad4`, CI 49135736042 aprovado. Checkout por DNS indisponível; implementação via API GitHub, sem alegar execução local do Angular/Prettier. Diretrizes Impeccable comp-led, craft-floor e Superpowers consultadas; launcher não disponível no checkout. O contrato visual é a referência aprovada, não basta passar Axe. Revisão em dispositivos físicos segue pendente.

Decisão final de composição: os pontos são botões com rótulos e substituem o seletor redundante no rodapé; as setas e a posição continuam disponíveis, com teclado esquerdo/direito e gesto por toque. Período aparece no botão de filtros da análise e a ação Novo gasto permanece nas movimentações. Verificação prevista com toque emulado, teclado, categoria única conhecida e retorno da distribuição ao limpar filtros. Não são evidências executadas do candidato.

Refinamento aprovado pelo proprietário após inspeção: alinhar os dois níveis de navegação, restaurar superfície inteira da comparação e reutilizar seletor compacto de competência. Planejamento passa a manter somente objetivo e ação Simular conquista; diálogo adaptativo monta simulador sob demanda. Não duplicar seletor ou infraestrutura de modal.
