# Interações adaptativas — C#ASH

Contrato da revisão estrutural solicitada pelo proprietário. Modo de uso: Operate, aplicação financeira pessoal local-first. Preservar identidade Amethyst Graphite, Angular standalone, SQLite WASM/OPFS, centavos inteiros, seis rotas, dados e privacidade. Estas são especificações e exemplos, não implementação ou homologação.

## Estrutura da experiência

Listagens primeiro: Gastos fixos, Transações e Carteira apresentam título, ação primária, resumo compacto, busca/filtros e conteúdo principal. Cadastro/edição não ocupa coluna permanente. Desktop usa tabela ou lista alinhada por colunas conforme conteúdo; mobile transforma registros em linhas empilhadas com valor, situação e ação legíveis. Cabeçalho e controles não se esticam indefinidamente. Evitar cards aninhados, divisórias excessivas e duplicação de títulos/ações.

### Sobreposições reutilizáveis

- Cadastro: diálogo central de largura máxima apropriada ao conteúdo no desktop; bottom sheet em telas estreitas. Título/fechar, área rolável e rodapé de ações. Não esconder campos sob teclado virtual ou navegação inferior. Preferir CDK ou dialog nativo; uma implementação adaptativa, não duas versões desconectadas.
- Filtros: drawer à direita em telas amplas; bottom sheet no mobile. Título, opções agrupadas por finalidade e ações Limpar/Aplicar. Contador e chips no contexto da tela. Estado temporário separado do aplicado; fechar/cancelar não altera recorte. Limpar no painel altera rascunho; aplicar confirma. Chip externo remove diretamente a dimensão correspondente. Período padrão explícito, sem contar padrão como filtro adicional.
- Acessibilidade: foco inicial significativo, trap de foco, retorno ao acionador (fallback quando removido), Escape fecha somente camada superior, aria-labelledby, ações por teclado, rolagem do conteúdo de fundo bloqueada quando modal. Fechar cadastro alterado exige confirmação; falha de gravação conserva campos. Salvar somente confirma após persistência. Evitar gesto como única forma de fechar ou navegar.
- Movimento: entrada desktop por opacidade/deslocamento curto, drawer por translação horizontal e bottom sheet por translação vertical com desaceleração natural, aproximadamente 220–300 ms; saída mais curta, sem atrasar estado. Reduced-motion remove deslocamento; sem autoplay, animação permanente ou dependência adicional.

### Calendário

Selecionar dia/mês/ano diretamente; modo mês inicia seleção de mês, cabeçalho do ano abre grade de anos navegável em blocos. Modo data permite trocar mês/ano e escolher dia válido, sem modificar valor confirmado apenas por navegar no painel. Voltar ao valor atual ao cancelar. Controles externos de período podem confirmar mês anterior/próximo, diferenciados do browsing interno. Campo opcional sem valor mostra 'Sem término' ou placeholder adequado, não data atual fictícia; limpar restaura ausência real. Datas locais, ano bissexto, viradas, meses curtos e formatação PT-BR. Chevron/calendário/fechar SVG padronizado. Posicionamento adaptativo em viewport e overlays, sem corte, com nomes acessíveis, seleção anunciada e retorno de foco.

## Gastos fixos

Recorrência sem término ou até competência YYYY-MM inclusive. Modelo já tem vigenteAte; não persistir flag redundante por conveniência. Último vencimento = dia cadastrado limitado ao último dia do mês final. Estado operacional encerrado após esse dia, derivado da data civil local; não exige app aberto no momento da virada. Estado da recorrência e situação de pagamento são dimensões distintas. A previsão da última competência continua historicamente correta; após ela, não gerar previsão ou permitir lançamento de parcela nova. Uma parcela final vencida e não paga continua acessível na competência correspondente, podendo registrar pagamento sem duplicar. Preservar transações, não apagar conta, não marcar paga por data. Tela atual prioriza contas vigentes e pendências relevantes; encerradas consultáveis via filtro. Não inferir competências anteriores à existência de uma conta sem dados de início confiáveis; não inventar início retroativo nem mudar silenciosamente o comportamento histórico. Avaliar necessidade de evolução do modelo separadamente.

## Filtros e coerência de dados

Reutilizar FiltroTransacoes e agregações existentes, ampliar somente dimensões justificadas. Dashboard/Transações: período, categoria, descrição normalizada, tipo receita/despesa, origem fixa/avulsa por origemFixoId e pagamento por identificador estável do cartão/método. Ordenação da lista independente do total. Carteira: seleção de cartão e filtros de atividade; Fixos: competência, vigência, situação de pagamento, descrição, categoria e método. Não filtrar páginas sem finalidade.

Filtros intersectam; opções dentro de cada dimensão ignoram apenas o próprio filtro quando necessário à troca de seleção. Aplicar, limpar, chips e gráficos usam fonte única de estado aplicado. CSV e navegação para histórico preservam recorte, não apenas página visível. Filtros não alteram dados nem criam duplicatas. Preferências de interface podem persistir; não persistir filtros financeiros sensíveis sem justificativa. Valores ocultos não vazam por gráficos/labels/tooltips.

## Dashboard fluido

Hierarquia: título, período e ações compactas; resumo financeiro; visão de evolução; análises complementares e registros recentes/objetivo. Composição por importância, não uma pilha de painéis de largura integral. Desktop amplo pode mostrar dois gráficos legíveis simultaneamente, com largura útil limitada e sem esticar textos; tablet adapta quantidade; mobile mostra um gráfico por vez em trilho horizontal com scroll snap e indicação da próxima visualização, sem overflow do documento. Navegação por setas, toque/arraste horizontal e teclado, rolagem vertical preservada, indicador de posição acessível, sem avanço automático. Evitar múltiplos gráficos idênticos ou carrossel que esconda indicador essencial; títulos/legendas informam a função de cada gráfico.

Análises: evolução de despesas, categorias, formas de pagamento/cartões e distribuição dos gastos registrados, conforme dados reais. Tooltip, seleção por clique/toque e alternativa textual; seleção interage com filtros e link Ver transações equivalente. Sem série inventada, sem inferir fatura ou saldo bancário. Gráficos e lista compartilham recorte. Comparação anterior mantém filtros equivalentes ou mostra indisponível. Renda mensal cadastrada, meta e previsão de fixos são valores globais explicitamente identificados; não apresentar como resultado filtrado nem usar recorte parcial como saldo. Definir a diferença de renda somente com base adequada, rotulando seu significado.

## Critérios de aceite e verificação

- Matriz Chrome automatizada 320/390/768/1440/2560/3440 em raiz e subdiretório; adicionalmente verificar composição real nos dois temas, zoom 200%, mobile paisagem e toque/teclado. Não confundir ausência de overflow com qualidade visual.
- Dados fictícios zero/um/muitos registros, nomes longos, números grandes, filtro vazio, falha e gravação; capturas de listas, cadastros/filtros abertos, calendário com ano, Dashboard e carteira populados.
- Vigência inclusiva, encerramento após último vencimento, meses curtos e bissextos, dezembro/janeiro, reload após app fechado, último pagamento pendente, rejeição de competência posterior, deduplicação, histórico e backup preservados.
- Aplicação/cancelamento de filtros, interseção, seleção de gráfico, remoção de chip, CSV, comparação equivalente e deep link; setas e gesto no trilho, foco e reduced-motion.
- Verificar tema claro/escuro, contraste e estados de controles, nenhuma dependência remota ou publicação. Code review, CI completa e inspeção renderizada agrupada; homologação física e leitor de tela registrados separadamente. Não integrar com problemas visuais conhecidos.

Impeccable: referências shape/operate/adapt/animate consultadas nas revisões; launcher e detector não disponíveis na sessão. Contrato não equivale a auditoria independente ou implementação.

## Fechamento, legibilidade e movimento dos filtros

Filtros de Início, Transações, Fixos e Carteira fecham por toque ou clique no fundo, pelo botão Fechar e por Escape. O gesto deve começar e terminar fora do painel. Fechar descarta o rascunho e devolve foco ao acionador. Cadastros e confirmações exigem ação explícita e conservam suas proteções. O rodapé de filtros permanece visível enquanto os campos rolam.

O painel entra com deslocamento curto e saída de 150 ms. A direção acompanha o painel lateral ou a folha inferior. A preferência de movimento reduzido desativa as animações do diálogo. Em Transações, descrição e valor dividem a primeira linha quando há espaço e os metadados ganharam tamanho e espaçamento.

## Botões e composição responsiva

Ações textuais compartilham altura mínima de 44 CSS px, fonte de 14 CSS px, padding e raio. As variantes indicam importância ou risco pela aparência. O botão pode crescer quando o texto quebra. Em telas estreitas, cabeçalhos usam largura de acordo com o rótulo. Formulários e rodapés distribuem espaço quando isso ajuda o toque.

A área das páginas fica centralizada no espaço ao lado da navegação, inclusive em ultrawide. Início e Carteira recebem largura maior para painéis em paralelo. Transações, Fixos e Configurações têm largura moderada. Planejamento tem largura menor para leitura e edição. Em Início, despesas e recentes ficam lado a lado a partir de 1024 px com registros e empilhados em telas estreitas.

## Cabeçalho, rodapé e hierarquia de ações

O cabeçalho global reúne marca, busca, notificações, perfil local e alternância de tema. O perfil dá acesso às configurações do dispositivo. A preferência de tema usa o serviço existente e é persistida no navegador. Navegação lateral no desktop e inferior no celular. O rodapé fica no fluxo depois do conteúdo e reserva um espaço para a licença do projeto, a definir pelo proprietário.

A leitura em telas largas parte da marca e utilidades no topo, passa pelo título e contexto da página e encontra a ação primária na extremidade direita do cabeçalho da página. Em telas estreitas, título, ações e conteúdo seguem em ordem vertical. Ações primárias usam preenchimento violeta, secundárias usam contorno e texto em verde-azulado e terciárias usam texto neutro. Estados de sucesso, erro e atenção conservam cores semânticas próprias.
