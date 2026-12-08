# Revisão manual de acessibilidade — v1.0.0

Base: [relatório axe do CI #238](https://github.com/maicongaldino/csharp-cash/actions/runs/47952984104/artifacts/16120150914), execução 47952984104, head cb5d26b, build f4a689cd9aab3294487394e6e01593f44794e0e5. Foram 45 cenários sem violações automáticas, 43 entradas de revisão manual, exclusivamente color-contrast, com 175 ocorrências de alvos. Uma ocorrência repetida em vários estados não é um defeito confirmado nem uma aprovação. O relatório registra os seletores e as mensagens por cenário. Não substituir a verificação humana por nova execução do axe.

## Contraste a conferir

| Grupo | Entradas por contexto |
| --- | ---: |
| Dashboard e análise/gráficos | 8 |
| Transações | 4 |
| Confirmação de exclusão | 2 |
| Filtros de transações | 2 |
| Seletor de pagamento | 2 |
| Calendário | 2 |
| Fixos | 4 |
| Carteira | 4 |
| Planejamento | 6 |
| Configurações | 8 |
| Formulário de Fixos | 1 |
| Total | 43 |

Conferir os alvos reais de cada entrada, especialmente texto SVG/labels de gráficos (incluindo os tspan), rótulo da rota ativa no desktop, gradientes/textos dos cartões, ações de confirmação destrutiva, Aplicar/Limpar filtros, seletores de cartões e atalho do calendário. Identificadores SVG gerados variam entre builds; localizar o elemento pelo contexto e não fixar IDs transitórios. Medir cores efetivamente compostas sobre o fundo, incluindo transparência, gradientes e estados de foco/hover/seleção, conforme critérios WCAG 2.2 AA aplicáveis: texto normal 4,5:1, texto grande 3:1 e componentes/indicadores visuais 3:1 quando aplicável. Registrar a razão medida, o estado, a fonte de evidência e a decisão por alvo, sem excluir regras para passar. Corrigir contrastes comprovadamente inadequados, repetir axe e matriz visual nos dois temas.

## Jornadas humanas obrigatórias

- Teclado: Tab/Shift+Tab, pular conteúdo, busca Ctrl/⌘+K, filtros, calendário, seleção, confirmação e retorno de foco. Confirmar que o foco nunca fica encoberto pelo cabeçalho/rodapé ou diálogo.
- Zoom real 200% e reflow equivalente a 320 CSS px, texto ampliado e movimento reduzido: conteúdo e ações disponíveis, sem rolagem horizontal desnecessária, perda de texto ou controles fora da tela. Não confundir emulação de viewport com zoom.
- Leitor de tela: NVDA/Firefox ou Chrome no Windows; VoiceOver/Safari no macOS e iOS. Confirmar nomes, estado expandido/selecionado, erros associados, ordem de leitura, diálogo e descarte, anúncio de status sem repetir indevidamente, tabela alternativa dos gráficos e ocultação real de valores privados.
- Touch no Safari iOS: alvos e rolagem de diálogo, calendário, seletor, navegação, teclado virtual e recuperação de foco. Validar também seleção/download/restauração, PWA instalada e reabertura offline conforme matriz de compatibilidade.

Registro por cenário: SHA exato, navegador/versão, sistema/dispositivo, tema, viewport/zoom, ação, resultado esperado/observado, razão de contraste se aplicável, evidência fictícia e status (aprovado/falhou/não executado). Repetir os casos afetados após correções. Sem dados reais em capturas. Esta triagem classificou as entradas do relatório; não executou leitor de tela, zoom ou contraste visual, e não certifica conformidade WCAG. Manter CASH-0068 aberto até evidência humana e CI/homologação.

## Evidência parcial das capturas CI #238

Inspeção de dashboard-analise-1440-claro/escuro.png e carteira-1440-claro.png. Medição por pixels sólidos em quatro rótulos das barras e navegação ativa: sete das oito combinações texto/barra ficaram abaixo de 4,5:1, enquanto o texto da rota ativa apresentou 5,25:1 e 5,97:1. Correção de rótulos com fundo opaco em CASH-0068; aguardar novo candidato e repetir a verificação. Isto é evidência de dois estados estáticos, não aceite do contraste global, dos outros alvos, zoom ou leitores de tela.
