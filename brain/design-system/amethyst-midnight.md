# Amethyst Midnight — refinamento visual aprovado

Objetivo: identidade financeira pessoal com violetas, hierarquia clara, listagem prioritária e formulários organizados por finalidade. Escopo aprovado em 2026-12-05; manter a mesma branch e PR #22. Evoluir design system existente, não trocar biblioteca ou banco.

## Alternativas
- Retocar CSS: baixo custo, insuficiente para inconsistências de controles e hierarquia.
- Trocar biblioteca: risco e dependências desnecessários.
- Evoluir sistema existente (aprovado): tokens, controles compartilhados, composição e evidência em lote.

## Plano de execução
- [ ] Tokens e densidade: src/styles.css, campo-formulario.component.html, tests/tema.test.mjs; conferir contraste AA e limites de leitura. Primeiro incremento enviado, validação pendente.
- [ ] Seletor compartilhado: opções por ID estável, escolha/fechamento/foco acessíveis, navegação por teclado, lista arredondada no desktop e sheet em telas estreitas; compatível com modal nativo. Preservar categorias desconhecidas e cartões cadastrados, valor nulo e disabled. Testar Enter, Escape, setas, reabertura e persistência.
- [ ] Reorganizar formulários por grupos sem alterar ordem de foco; controles de 44px, largura de acordo com conteúdo. Gastos fixos: descrição, valor/categoria, recorrência, pagamento; transações: descrição, valor/data, categoria/pagamento; carteira: nome, limite, cor.
- [ ] Tema claro independente e preferência local (sem dados financeiros); contraste dos textos, controles, gráficos e estados. Não inverter por filtro CSS.
- [ ] Layout das seis rotas: dashboard com gráfico cedo, listagens compactas, cartões e atividade, progresso/planejamento, configurações agrupadas. Validar mobile 320/390, tablet 768, desktop 1440, ultrawide 2560/3440 e zoom 200%.
- [ ] Testes, inspeção renderizada nos dois temas, revisão técnica, atualização Brain e CI completa. Não publicar; merge só após aceite e checks.

## Revisão
Navegador sem suporte a picker personalizável; menu dentro de modal nativo; descrição/cartão longos; datas e montantes extremos; teclado virtual e reduced-motion; preservação de rascunhos, CSV, backup e PWA. Impeccable e Superpowers consultados, launcher e subagente independente indisponíveis no ambiente GitHub-only. Validar com dados fictícios; código enviado não é homologação.

## Incremento de seletores
Componente seletor-opcoes em top layer nativa para evitar recorte ou ficar atrás de modal; ancoragem desktop e sheet mobile. Categoria e pagamento preservam CVA e identificadores, inclusive opção histórica desconhecida. Seleção, cancelamento e retorno de foco têm casos no smoke. Ruling: usar diálogo nativo em vez de overlay CDK fora da top layer; custo é gestão de posição/foco no componente. Filtros nativos permanecem com melhoria progressiva até migração. Testes red/green não executados localmente (checkout e dependências indisponíveis); CI integral em lote.

## Incremento de formulários e filtros
Quinze seletores de filtros/ordenação migrados no commit 8049c1a. Cadastros reorganizados em grupos sem CSS de reordenação; descrição/nome em largura inteira, campos relacionados lado a lado quando há espaço, botões de largura equivalente e associação dos rótulos de filtros ao controle interno. Validação renderizada e testes ainda pendentes.

## Incremento de tema claro
TemaService inicializa e persiste somente preferência local, escuro padrão. Aparência em Configurações, tokens próprios, gráficos reagem ao tema. Smoke de alternância e persistência offline, contraste da paleta clara no teste de tema. Ruling: usar tokens e mapeamentos transitórios das classes legadas; migrar remanescentes na revisão visual. Sem execução de CI e sem inspeção renderizada do tema claro.

## Componentes compartilhados — composição
- `app-cabecalho-pagina`: título e descrição obrigatórios, projeção de ações da feature. Aplicado nas seis rotas; h1 único e layout adaptativo.
- `app-indicador-resumo`: rótulo, valor já formatado, dica opcional e tom semântico; oito usos em Fixos, Carteira e Planejamento. Preserva semântica de article por role e CSS de grid existentes.
- `app-acoes-filtros`: eventos limpar e aplicar independentes; quatro painéis de filtro. O rascunho e os critérios financeiros permanecem na feature.
Evitar componente genérico para cálculos, formulários com regras distintas ou cartões bancários exclusivos. Verificação: smoke exige h1 compartilhado nas seis rotas e larguras; CI pendente. CSS e componentes enviados; sem homologação visual.

## Reutilização de filtros e estados
- `app-botao-filtros`: quantidade e evento abrir, contador semântica/visual apenas quando positivo, ícone SVG; quatro telas.
- `app-filtro-chip`: conteúdo projetado, evento remover, nome acessível com indicação de remoção; onze usos nas quatro telas. Não modifica o recorte por conta própria.
- `app-estado-vazio`: título, descrição e ação projetada; cinco estados nas quatro telas. Mantém mensagens específicas de domínio.
- `app-modo-periodo`: booleano histórico e evento alterado, dois botões semânticos com aria-pressed; Dashboard e Transações. Compartilhado por comportamento idêntico, sem possuir formulário ou critérios financeiros.
Estilos usam tokens de ambos os temas e respeitam movimento reduzido. Testes e renderização pendentes. Não criar componentes de lista genéricos que escondam regras divergentes.

CI 47527113096 (7f30a9e): etapas anteriores ao ESLint aprovadas; ESLint apontou tabindex no diálogo e duas formatações. Corrigidos neste incremento e protegida propagação de Escape ao diálogo externo; validação do novo HEAD pendente.

CI 47527705091: ESLint detectou 15 correções de formatação e seletor de indicador incompatível com padrão do projeto. Formatação aplicada em 60c0324; indicador agora usa prefixo app como elemento e preserva semântica de article. Sem supressões. Nova validação pendente.

## Seletor de arquivos
`app-seletor-arquivo`: input nativo local com nome, rótulo acessível, estado desabilitado, remoção e seleção repetida do mesmo arquivo; apresentação em português nos dois temas. Consumidor mantém File, validações de conteúdo, limite e confirmação de substituição. ID do input preservado para os testes CDP. A vinculação via File System Access API permanece separada por semântica distinta. CI pendente.
