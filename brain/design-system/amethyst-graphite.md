# Amethyst Graphite — especificação funcional e visual aprovada

Referência canônica de comportamento para o redesign planejado. A proposta visual aprovada é conceitual, não captura do produto. Preservar identidade C#ASH, português brasileiro, PWA local-first/offline-first, SQLite WASM/OPFS, arquitetura Angular standalone feature-first e precisão em centavos. Consultar [comunicação inteligente](comunicacao-inteligente.md) e [DESIGN.md](../../DESIGN.md) para tokens e [lote](../roadmap/lote-amethyst-graphite.md) para execução. A proposta premium prevalece em composição; preservar serviços, comunicação inteligente e testes úteis da PR #22. As seis rotas existentes permanecem; não criar Relatórios separado, múltiplas metas, renda transacional, sincronização bancária ou autenticação só porque aparecem em mockups.

## Hierarquia e navegação

Sidebar grafite recolhível, item ativo ametista, ícones de traço coerente, sem emojis de interface. Barra superior: título, contexto, período quando aplicável e ação principal. Busca local Ctrl/Cmd+K, sem pesquisa de dados sensíveis por padrão, sinônimos e normalização de acentos, setas/Enter/Escape, restauração de foco. Atalhos opcionais documentados e desativados em campos editáveis; nenhum comando destrutivo. Mobile com navegação inferior e Mais para destinos restantes, respeitando safe-area, sem encobrir conteúdo. Tablet com sidebar compacta; ultrawide aproveita largura em gráficos e painéis, sem esticar formulários ou textos indefinidamente.

## Dashboard

Resumo financeiro agrupado; destaque para comparação por período, gráficos de evolução e categorias, transações recentes e objetivo. Ação de ocultar valores também cobre labels, tooltips e gráficos monetários enquanto ativa; não é mecanismo criptográfico. Números podem transitar suavemente sem alterar valor final ou foco. Comparação sem denominador válido exibe indisponível, não infinito. Insights locais explicáveis: maior categoria, variação calculável e progresso; não afirmar saúde financeira ou aconselhamento individual. Usar renda registrada e despesas existentes, não inventar entradas mensais históricas. Exemplo fictício: renda R$ 4.800,00, gastos R$ 3.276,90, diferença R$ 1.523,10. Clique no resumo de gastos abre Transações com recorte equivalente; botão voltar preserva navegação previsível. Não duplicar dados no armazenamento.

## Transações: análise e histórico

Modos Lista, Gráficos e Combinado com preferência de visualização local não financeira. Lista é tabela no desktop e registros legíveis no mobile. Cadastro/edição em painel lateral no desktop e painel/tela adaptada no mobile, com validação, cancelamento seguro e foco restaurado. Gráficos são controles de filtro com alternativa textual acessível. Em Gráficos, seleção oferece ação Ver transações com contagem e recorte preservado; em Combinado, a lista atualiza imediatamente. Indicadores mostram total e quantidade do recorte. Não inventar tipo de transação, método de pagamento ou vínculo que o schema não suporta.

| Registro fictício | Categoria | Valor |
| --- | --- | ---: |
| Aluguel | Moradia | R$ 1.250,00 |
| Supermercado | Alimentação | R$ 420,00 |
| Restaurante | Alimentação | R$ 180,00 |
| Combustível | Transporte | R$ 280,00 |
| Farmácia | Saúde | R$ 150,00 |
| Streaming | Lazer | R$ 89,90 |

Total R$ 2.369,90. Selecionar Alimentação resulta em dois registros e R$ 600,00. A seleção de categoria no gráfico e no filtro manual usa a mesma fonte de estado. Clicar novamente remove esse filtro; outros filtros permanecem. Chip removível anuncia estado; Limpar filtros remove todos os filtros ativos, mantendo o período padrão explícito. Filtros de dimensões diferentes intersectam; gráficos mostram distribuição dentro dos demais filtros, mantendo opções da própria dimensão para permitir troca de seleção. Não ocultar alternativas por filtragem circular. Agregações em centavos, datas locais coerentes, tooltip com valor, percentual e base explícitos; CSV exporta exatamente o recorte (não apenas a página), conforme regras de segurança existentes. Estado vazio ensina a remover filtros ou cadastrar a primeira transação. Evolução diária/semanal/mensal, categoria e meios de pagamento conforme dados disponíveis, sem série inventada.

## Carteira

Cartões como foco visual: cores personalizáveis existentes, gradiente discreto e textura local; não reproduzir marcas bancárias sem ativos autorizados. Carrossel com controles visíveis, seleção por teclado/toque, indicador de posição e adicionar cartão. Cartão selecionado atualiza detalhe de limite cadastrado e transações vinculadas; não inferir fatura, limite disponível ou utilização real sem modelo e cálculo sustentado. Não armazenar número completo, CVV ou dados bancários. Zero cartões: chamada de cadastro; um cartão: sem controles redundantes; muitos cartões: navegação previsível sem autoplay. Efeito 3D leve somente em ponteiro preciso, sem comprometer leitura ou foco; gesto não é única forma de navegação. Seleção excluída volta a item válido ou estado vazio.

## Demais telas

Gastos fixos: separar pendentes/pagas, evidenciar vencimento e ação de pagamento, preservar regras de recorrência. Planejamento: meta e progresso com valores reais, estado sem meta, atingida e superada; exemplo R$ 7.200,00 de R$ 10.000,00 = 72%, faltam R$ 2.800,00. Configurações: aparência, dados/privacidade, backup/restauração e instalação PWA agrupados por finalidade; nenhum gesto ou animação substitui confirmação segura. Preservar as funcionalidades e identidade visual aprovadas.

## Movimento e desempenho

Movimento comunica ação e continuidade, não decoração permanente. Valores 300 ms, filtros 200 ms, navegação 180 ms, expansão 250 ms, confirmação 150 ms, troca de cartão 350 ms como referências, não esperas artificiais. Usar CSS transform/opacity e mecanismos existentes; sem biblioteca adicional por padrão, sem autoplay ou animações contínuas. Respeitar prefers-reduced-motion, manter feedback de estado e alternativas sem movimento; conteúdo disponível mesmo se animação falhar. Atualizar gráficos sem recriações desnecessárias, preservar foco, interromper transições obsoletas e evitar renderizações excessivas.

## Aceite transversal

Tema claro e escuro, contraste verificável, navegação por teclado, nomes acessíveis, foco visível, alternativa a gráficos clicáveis, leitura com zoom e toque. Testar 320, 390, 768, 1440, 2560 e 3440 px, sem overflow global; tabela pode ter região rolável identificada quando indispensável. Estados vazio, erro, carregamento, sucesso, dados extremos, labels longas, offline e reload. Preservar dados existentes e gates de CI; sem logs de dados reais. Capturas fictícias renderizadas em 390/1440/3440 px; comparação visual com proposta, não falsificar screenshots. Impeccable: referências shape/animate/operate consultadas; launcher e detector não executados neste ambiente, PRODUCT.md inexistente em develop na consulta. Executar auditoria real quando disponível e registrar resultados, sem declarar aprovação antecipada.

## Revisão estrutural de operação

Prevalece sobre a proposta anterior de cadastro em painel lateral permanente: consultar primeiro, editar em diálogo central (desktop) ou bottom sheet (mobile). Filtros em drawer à direita no desktop e bottom sheet no mobile, estado aplicado separado do rascunho, contador e chips removíveis. Dashboard com trilho horizontal de gráficos e navegação equivalente por botões/teclado, composição adaptada e sem rolagem horizontal global. A [especificação de interações adaptativas](interacoes-adaptativas.md) estabelece critérios concretos, inclusive vigência inclusiva por competência, estado encerrado derivado e histórico preservado. Reabrir critérios visuais; evidências de CI anteriores não comprovam esta revisão.
