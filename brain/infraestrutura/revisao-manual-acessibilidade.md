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


## Evidência adicional do CI #245

Build 642994af9f4a60bcb323f0774de04836cbc855cd, [axe](https://github.com/maicongaldino/csharp-cash/actions/runs/47977299882/artifacts/16129759812) com 42 entradas incompletas, 174 ocorrências, exclusivamente color-contrast. [Capturas](https://github.com/maicongaldino/csharp-cash/actions/runs/47977299882/artifacts/16130594248), viewport 390×900, ambos os temas; amostragem dos pixels sólidos de texto e fundo, excluindo bordas antialiasadas, razão calculada por luminância sRGB.

| Alvo | Claro: texto/fundo | Razão | Escuro: texto/fundo | Razão |
| --- | --- | ---: | --- | ---: |
| Cancelar exclusão | #0f655b/#ffffff | 6,92:1 | #99f6e4/#202024 | 12,88:1 |
| Excluir transação | #ffffff/#b91c1c | 6,47:1 | #ffffff/#b91c1c | 6,47:1 |
| Limpar filtros | #0f655b/#f0f0f2 | 6,08:1 | #99f6e4/#29292e | 11,48:1 |
| Aplicar filtros | #ffffff/#7045c4 | 6,29:1 | #20152f/#b69af7 | 7,40:1 |
| Cartão viagens e Cartão exemplo no seletor | #222226/#f0f0f2 | 13,93:1 | #f3f3f5/#29292e | 13,06:1 |
| Hoje no calendário | #7045c4/#ffffff | 6,29:1 | #b69af7/#202024 | 6,92:1 |

Estados estáticos dos alvos acima atendem ao contraste de texto AA. A revisão também examinou as seis telas em 390/1440 px nos dois temas, sem bloqueio visual evidente nas áreas capturadas; não comprova conteúdo fora da área, foco real, hover, zoom ou leitor de tela. Não baixar a lista de 42 entradas artificialmente: continuam registradas, inclusive SVG, gradientes de cartão, detalhes e navegação ativa. Rever estados e alvos restantes com navegador e tecnologia assistiva.


## Triagem do CI #267 — candidato f3f3c45

[Relatório axe](https://github.com/maicongaldino/csharp-cash/actions/runs/48198761171/artifacts/16235936344), ZIP SHA-256 `def7f7e8a4d9461ab77c7a2334ae9f02667e7841d0f762458ba80bdd4d73ee1e`, conferido localmente: 56 cenários, zero violações, 49 entradas, 174 alvos, todos color-contrast. Motivos: 96 sobreposições, 56 nós com imagem, 16 gradientes, 6 textos curtos. As novas entradas incluem menu de Fixos, lembrete, formulário de Fixos e atalho de preferências da central. [Capturas](https://github.com/maicongaldino/csharp-cash/actions/runs/48198761171/artifacts/16235966294): inspecionados mosaicos de 48 estados principais (seis telas, dois temas, 320/390/1440/3440) e 15 capturas dos ajustes recentes. Evidência estática parcial; não substitui a avaliação de cada alvo em estados interativos. Cores sólidas amostradas nas regiões do cabeçalho dos dois temas e no rodapé da central mobile confirmam os pares abaixo; razões calculadas por luminância sRGB.

| Alvo | Texto/fundo | Razão |
| --- | --- | ---: |
| Rota ativa clara | #7045c4/#eee8f7 | 5,25:1 |
| Rota ativa escura | #b69af7/#30283e | 5,97:1 |
| Marca clara | #ffffff/#7045c4 | 6,29:1 |
| Marca escura | #20152f/#b69af7 | 7,40:1 |
| Atalho Preferências na central mobile clara | #7045c4/#ffffff | 6,29:1 |

Pares estáticos atendem ao mínimo de contraste de texto AA. Não marcar as 49 entradas como resolvidas: verificar individualmente os demais alvos, gradientes, SVG, hover/foco, zoom e leitor de tela. Tentativa de abrir o artefato do CI no Chromium 144.0.7559.96 via servidor loopback resultou em `ERR_BLOCKED_BY_ADMINISTRATOR`; não houve nova execução interativa. Manter critérios de CASH-0068 e compatibilidade pendentes.


## Triagem do CI #276

[Relatório](https://github.com/maicongaldino/csharp-cash/actions/runs/48691126159/artifacts/16477110675), SHA-256 `ff256e6a4b5262bce24ab3244ed82a284cd9665b615483d6b452292683a8e67a`, conferido. 64 cenários, zero violações automáticas, 59 entradas manuais e 184 ocorrências de alvos. 51 entradas são color-contrast (176 alvos); oito são aria-prohibited-attr (oito alvos), no progresso das duas etapas de criação de senha em 390/1440 px e ambos os temas. Corrigir semântica e repetir CI; não declarar as oito resolvidas até nova evidência. Contraste, leitor de tela, teclado e zoom continuam pendentes. Os números históricos acima correspondem aos respectivos builds.


CI #277: 64 cenários, zero violações automáticas, 51 entradas exclusivamente color-contrast/176 alvos; oito ocorrências ARIA resolvidas. Capturas da jornada de confirmação mobile: Voltar 6,08:1 e 11,48:1; título do aviso 6,16:1 e 11,21:1; texto 5,34:1 e 7,75:1, claro/escuro respectivamente. Evidência estática parcial; preservar critérios por alvo, zoom, teclado e leitor de tela. Ver [checkpoint PR #48](https://github.com/maicongaldino/csharp-cash/pull/48#issuecomment-7607017902).
