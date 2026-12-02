# C#ASH — Amethyst Graphite

Proposta documentada em 2026-12-02; implementação adiada a pedido do proprietário até a conclusão do lote CASH-0017–0025. Não é a especificação vigente da interface. Em 2026-12-02, ampliada para planejamento do lote CASH-0032–0047 com comunicação inteligente, fluxo de cadastro e responsividade. Interface de operação financeira pessoal, local-first, com prioridade para leitura, confiança e agilidade. Não é uma landing page.

## Sistema visual
- Fundo #101317, navegação #16191f, superfície #191e24, separadores #30343d.
- Ação principal #a78bfa com texto #191226; seleção #302642 com texto #c4b5fd.
- Rosa #f472b6 complementar em dados, não como decoração constante; verde, âmbar e vermelho reservados a estados semânticos com rótulos.
- Texto #f4f5f6 e secundário #9ba7b4. Uma família sans de sistema, numerais tabulares; sem fontes remotas.
- Bordas discretas, raios 12px em painéis, 8px em controles, sem brilho decorativo. Hierarquia por composição e tipografia.
- Ícones SVG de traço consistente. Não usar emoji como ícone de interface.

## Navegação
Desktop: sidebar persistente expandida ou compacta, preferência local, rótulo acessível mesmo quando oculto. Mobile: navegação adaptada sem esconder ações essenciais. Tablet: navegação compacta ou retrátil conforme largura.
Busca global local de páginas e ações, normalização de acentos e sinônimos. Ctrl/Cmd+K, navegação por teclado e retorno de foco; nenhum comando destrutivo direto. Atalhos opcionais, sem conflito com digitação, modais ou navegador. Preferências de UI não contêm dados financeiros.

## Composição
Dashboard: período e ação principal juntos; resumo financeiro agrupado, gráficos de tamanhos proporcionais à importância. Transações: leitura de tabela no desktop e lista adaptada no celular. Fixos: vencimento e pagamento claros. Carteira: limites e informações reais, sem números fictícios. Planejamento: metas e gravação explícita. Configurações: organização por finalidade.
Limitar largura de leitura sem desperdiçar ultrawide. Dados e regras existentes preservados. Sem dependências externas por padrão.

## Aceite futuro
Inspeção renderizada em desktop e mobile; matriz 320–3440px, foco, teclado, contraste, estados vazios, erro e carregamento. Testes de comandos, navegação, offline e PWA. Impeccable: referências consultadas, launcher/detector e inspeção visual ainda indisponíveis neste ambiente. Não declarar aprovação visual antes da evidência.

## Experiência viva e comunicação inteligente
Requisitos aprovados para planejamento: gráficos modernos com finalidade explícita, tooltips e alternativas textuais, contraste, legenda, atualização localizada; manter ApexCharts inicialmente. Não inventar séries, não esconder dados por carregamento e não atrasar ações artificialmente. Skeleton apenas quando necessário, progresso real em backup/restauração, confirmar escrita antes de sucesso. Interface comunica fatos e próximos passos, sem julgamento.
Formulários com rótulos permanentes, agrupamento lógico, leitura em Z somente quando apropriada, ordem DOM/tab natural, uma coluna no mobile, validação inline e preservação de campos em falhas. Toque desejável 44px, zoom 200%, contraste WCAG AA, foco e movimento reduzido. Mobile com navegação compacta e ações essenciais; ultrawide com composição útil sem esticar formulários. Sem alteração financeira ou publicação.
Consultar [comunicação inteligente](brain/design-system/comunicacao-inteligente.md) e [tarefas](brain/tarefas/INDEX.md). Preferir arquitetura existente a novas dependências. Impeccable shape/operate/clarify/delight/harden/animate consultados; Superpowers brainstorming consultado. Launcher/detector não executados neste ambiente; evidências renderizadas do redesign pendentes.
