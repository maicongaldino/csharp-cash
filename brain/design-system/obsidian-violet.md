# Obsidian Violet — identidade visual aprovada

Decisão do proprietário, 2026-12-06. Substitui Amethyst Midnight como direção cromática do C#ASH; não substitui a estrutura e interações aprovadas na PR #22 (integrada à develop em cbd8254). CASH-0048.

## Estratégia
Produto financeiro pessoal, local-first, de uso frequente. Entre Amethyst Graphite, Obsidian Violet, Slate Orchid e Soft Mauve, o proprietário escolheu Obsidian Violet: superfícies essencialmente neutras, violeta reservado à marca, ações e seleção, rosa complementar pontual. Não recriar todas as telas nem introduzir novos estilos de navegação. Aproximadamente 85% neutros, 10% violeta e 5% rosa/complementos como intenção visual, não métrica rígida.

## Tokens aprovados
| Papel | Escuro | Claro |
|---|---|---|
| Fundo da aplicação | #121214 | #F6F6F7 |
| Fundo da navegação | #19191C | #FAFAFB |
| Superfície | #202024 | #FFFFFF |
| Borda de superfície | #333338 | #E2E2E6 |
| Ação primária | #B69AF7 | #7045C4 |
| Rosa complementar | #DFA0C1 | #B34E85 |
| Seleção | #30283E | #EEE8F7 |
| Texto | #F3F3F5 | #222226 |
| Texto secundário | #A6A6AF | #65656E |
| Texto da ação primária | #20152F | #FFFFFF |

Tokens complementares propostos pelo planejamento, sujeitos a ajuste por contraste: elevação #29292E / #F0F0F2; borda de controle #777780 / #85858F; foco #B69AF7 / #7045C4. Preservar a semântica de sucesso, erro, atenção e informação (texto/ícone além da cor); rosa não deve sinalizar erro por padrão. Manter contraste WCAG AA: texto comum >=4.5:1; texto grande e indicadores/controles necessários >=3:1. Cálculo preliminar das cores aprovadas: botão escuro 7.40:1, claro 6.29:1, texto secundário escuro no painel 6.72:1 e claro no fundo 5.34:1; não equivale a auditoria renderizada.

## Aplicação
- Cabeçalho, menu superior, Dock, menu mobile, perfil, busca, notificações: superfície neutra e seleção violeta contida; ícones inativos monocromáticos. Sem alterar geometria, breakpoints, atalhos, preferência ou comportamento.
- Cards, tabelas, formulários, diálogos e popovers: neutros, elevação discreta, separadores suaves. Resumo financeiro destaca números por tipografia; retirar tintas violetas decorativas de grandes superfícies.
- Gráficos: violeta na série principal quando apropriado, rosa apenas como complemento; outras categorias distinguíveis, legendas e valores preservados. Sem perder significado das séries, categorias, estados financeiros nem cores de cartões personalizadas.
- Estados hover/foco/seleção, vazios, erros, sucessos e feedbacks consistentes. Preservar animações funcionais e prefers-reduced-motion. Sem introduzir gradientes/glows decorativos, novos layouts, dependências ou fontes.
- Revisar tokens CSS, aliases, Tailwind, Material, cores de SVG e ApexCharts, tema de navegador/PWA, favicon e assets de marca quando pertinente; não alterar dados nem cores personalizadas pelo usuário.
- Tema claro e escuro independentes; preferência atual, escuro padrão e persistência preservados. Não publicar produção antes de autorização.

## Aceite
Comparar capturas antes/depois nas seis rotas, ambos temas, 390/1440/3440px; executar matriz existente 320–3440px, paisagem e zoom 200%, superior e Dock, popovers, formulários e estados semânticos. Verificar contraste computado, gráficos, legibilidade, PWA/offline, tema após reload. Até duas rodadas de revisão visual com Impeccable, code review e CI completos. Dados fictícios; homologação humana separada. Não declarar aprovação visual sem evidência.

## Barra de estado aprovada
Rodapé desktop compacto, fundo neutro, dados locais, estado de backup baseado no histórico real, conectividade reportada pelo navegador, atalhos e versão em popovers não modais. Preservar posição acima do Dock e esconder no mobile; versão e Sobre acessíveis no perfil. Sem indicadores de segurança/backup atualizados sem evidência, sem release notes fictícias. Preservar todas as rotas, avisos, foco e responsividade.

## Decisão posterior — CASH-0049
Menu desktop exclusivamente superior; Dock removido. Referências anteriores ao Dock são históricas e não se aplicam ao aceite atual. Mobile inferior e barra de estado desktop preservados. Configurações de Aparência: tema claro/escuro.
