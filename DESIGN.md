# C#ASH — Direção visual vigente

A referência ativa é [Obsidian Violet](brain/design-system/obsidian-violet.md), com superfícies neutras, violeta pontual e dois temas. A navegação vigente é exclusivamente superior no desktop e inferior no mobile (CASH-0049); sidebar e Dock foram descartados. Cadastro e edição usam diálogos adaptativos, filtros em painel lateral/bottom sheet, busca não modal, rodapé funcional desktop e componentes compartilhados. Preservar acessibilidade, foco, contraste, movimento reduzido, responsividade de 320 a 3440 px, dados e funcionamento offline. Consulte [qualidade UX/UI](brain/design-system/qualidade-ux-ui.md) e as tarefas vigentes para evidência de aceite. Não redesenhar nem publicar sem autorização aplicável.

## Central de análises — referência aprovada em 2026-12-13

O contrato específico de [redesign da central](brain/roadmap/redesign-central-analises.md) prevalece sobre a composição anterior de gráficos empilhados. Uma página ativa, grupos temáticos, resumo contextual, gráfico protagonista com complemento no desktop, navegação lateral opcional no celular, controles explícitos e estados com poucos dados. Mantém a identidade Obsidian Violet e todos os contratos de acessibilidade e privacidade.

## Arquitetura de estilos vigente

CSS moderno e Tailwind 4.3.5, variáveis CSS semânticas para os temas, encapsulamento padrão do Angular. Estilos exclusivos junto ao componente; composição e contratos compartilhados nas folhas globais. A organização em [CASH-0085](brain/tarefas/CASH-0085.md) preserva a referência visual homologada `a63cb96`, inclusive animação de aviso de backup, top layer, foco e movimento reduzido. Nenhuma redefinição de identidade.

## Histórico de decisões — Amethyst Graphite e evoluções

Os trechos abaixo são registros históricos, não instruções ativas quando conflitam com decisões posteriores. Menções a implementação pendente refletem o momento da decisão; o status atual está no Brain.

Proposta aprovada pelo proprietário para o próximo lote CASH-0032 a CASH-0047 após a integração do portfólio. A implementação inicial está na PR #22; esta direção premium é a referência definitiva dos refinamentos, não descrição de tudo já entregue. Interface de operação financeira pessoal, local-first, com prioridade para leitura, confiança e agilidade. Não é uma landing page.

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

## Refinamentos aprovados

- Dashboard: resumo interativo, troca de período animada, privacidade visual, comparação e insights locais explicáveis.
- Transações: Lista, Gráficos e Combinado com filtros compartilhados, gráficos clicáveis e exportação do recorte.
- Carteira: cartões personalizados, carrossel controlável e microinterações com profundidade discreta; mostrar apenas dados sustentados pelo modelo.
- Tema claro equivalente, turquesa #2dd4bf como destaque de dados quando necessário; sem confundir cor de categoria com semântica de sucesso.
- Transições curtas e intencionais, prefers-reduced-motion e alternativa acessível para gestos e gráficos.

Detalhes, exemplos, estados, regras de interação e aceite em [Amethyst Graphite](brain/design-system/amethyst-graphite.md). Sequência e contrato em [lote CASH-0032–0047](brain/roadmap/lote-amethyst-graphite.md). As imagens conceituais não são evidências de implementação.

## Experiência viva e comunicação inteligente
Requisitos aprovados para planejamento: gráficos modernos com finalidade explícita, tooltips e alternativas textuais, contraste, legenda, atualização localizada; manter ApexCharts inicialmente. Não inventar séries, não esconder dados por carregamento e não atrasar ações artificialmente. Skeleton apenas quando necessário, progresso real em backup/restauração, confirmar escrita antes de sucesso. Interface comunica fatos e próximos passos, sem julgamento.
Formulários com rótulos permanentes, agrupamento lógico, leitura em Z somente quando apropriada, ordem DOM/tab natural, uma coluna no mobile, validação inline e preservação de campos em falhas. Toque desejável 44px, zoom 200%, contraste WCAG AA, foco e movimento reduzido. Mobile com navegação compacta e ações essenciais; ultrawide com composição útil sem esticar formulários. Sem alteração financeira ou publicação.
Consultar [comunicação inteligente](brain/design-system/comunicacao-inteligente.md) e [tarefas](brain/tarefas/INDEX.md). Preferir arquitetura existente a novas dependências. Impeccable shape/operate/clarify/delight/harden/animate consultados; Superpowers brainstorming consultado. Launcher/detector não executados neste ambiente; evidências renderizadas do redesign pendentes.

Em conflitos de composição, prevalece a especificação premium; preservar comportamento e evidências anteriores.

## Revisão estrutural solicitada pelo proprietário — listagem primeiro

As capturas reais rejeitadas pelo proprietário são evidência de insuficiência visual; CI sem overflow não equivale a aprovação do design. Em conflito com descrições anteriores, prevalece: listagens como conteúdo principal em Fixos, Transações e Carteira, cadastro/edição em diálogo central no desktop e bottom sheet no mobile, filtros em painel lateral direito no desktop e bottom sheet no mobile. Componentes compartilhados, foco restaurado, rolagem interna, ações acessíveis com teclado virtual, safe-area, transições 220–300 ms e alternativa reduced-motion. Calendário compartilhado com SVG, seleção direta de dia/mês/ano, limpeza de campos opcionais e posicionamento adaptativo. Dashboard com composição horizontal fluida, gráficos navegáveis por gesto e botões/teclado, sem autoplay, filtros por período, categoria, descrição, tipo/origem e método de pagamento/cartão cadastrado. Usar [contrato de interação](brain/design-system/interacoes-adaptativas.md). Preservar histórico e dados; vigência de fixos conforme regra detalhada em [CASH-0037](brain/tarefas/CASH-0037.md). A homologação anterior não autoriza merge/publicação deste redesign.

## Evolução aprovada — Amethyst Midnight
Em 2026-12-05 o proprietário aprovou a evolução para superfícies violetas, controles arredondados, distribuição de campos por finalidade e layouts adaptativos. Prevalece sobre a paleta anterior. Escuro padrão: fundo #100d19, navegação #171121, superfície #191426, elevação #251c36, borda #352a49, roxo #a78bfa, lavanda #d8b4fe, rosa #f472b6, turquesa #2dd4bf, texto #f4edff e secundário #b8aacb. Tema claro proposto: #f5f2fa, #fdfbff, #6d42cf e #eae0fc; implementação e escolha persistente ainda pendentes. Controles 12px, painéis 16px, conteúdo máximo 100rem, formulários e atividades limitados conforme finalidade. Preservar dados, comportamento offline e preferências. A proposta de selects compartilhados e acessíveis exige revisão da top layer de diálogos, teclado, toque e fallback. O primeiro incremento usa picker CSS nativo personalizável quando suportado; não equivale ao componente compartilhado final. Ver [plano Midnight](brain/design-system/amethyst-midnight.md).

## Refinamento de navegação aprovado — 2026-12-06
Registro histórico: a composição desktop descrita anteriormente como sidebar é substituída pelo [contrato de navegação adaptativa](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/docs/superpowers/specs/2026-12-06-navegacao-desktop-design.md): menu superior agrupado padrão, Dock opcional, lupa com popover não modal e tema dentro do perfil. Mobile inferior e telas existentes preservados. [Plano](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/docs/superpowers/plans/2026-12-06-navegacao-desktop.md). Implementação ainda pendente; não representa evidência visual.

A implementação reúne os seis links em um único menu adaptativo. No desktop, o indicador acompanha a rota ativa. O Dock reserva espaço abaixo do conteúdo quando selecionado. Busca e perfil usam popovers não modais e mantêm o vínculo com as ações do cabeçalho. Em movimento reduzido, as mudanças de estilo, seleção e visibilidade são imediatas.

## Identidade aprovada — Obsidian Violet (2026-12-06)
Registro histórico: a [especificação Obsidian Violet](brain/design-system/obsidian-violet.md) prevalece exclusivamente nas decisões cromáticas sobre Graphite e Midnight. Preservar composição e navegação integrada na PR #22. [CASH-0048](brain/tarefas/CASH-0048.md) · [Plano](https://github.com/maicongaldino/csharp-cash/blob/a8dffe31535c8dce178f73a742c9fdbdfa7e1a42/docs/superpowers/plans/2026-12-06-obsidian-violet.md). Direção aprovada, implementação pendente.

## Refinamento aprovado — rodapé funcional
Adotar barra de estado compacta descrita em [Obsidian Violet](brain/design-system/obsidian-violet.md#barra-de-estado-aprovada), sem alterar navegação ou dados. Mobile permanece sem rodapé; informações no perfil e configurações.

## Navegação desktop única — decisão de 2026-12-06
CASH-0049 substitui a escolha de estilos de navegação: exclusivamente menu superior no desktop, inferior no mobile. Dock e preferências removidos; valores legados ignorados. Aparência mantém apenas seleção de tema. Preservar footer, busca e indicador ativo.
