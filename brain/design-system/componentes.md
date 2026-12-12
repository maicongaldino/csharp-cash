# Componentes

## Regra obrigatória de reutilização

Antes de implementar ou alterar uma interface, consultar o Design System e os componentes compartilhados existentes. Quando houver reutilização prevista ou identificada em outra tela ou feature, criar ou extrair um único componente compartilhado e adotá-lo nos consumidores envolvidos. Não copiar markup, estilos ou lógica de interação para outra tela.

- `src/app/design-system/components`: componentes genéricos de apresentação e interação, como painéis, botões, campos, seletores, diálogos, avisos e estados vazios.
- `src/app/shared/components`: componentes funcionais reutilizados por diferentes features, sem depender de uma feature específica.
- `src/app/features/<feature>/components`: componentes exclusivos daquela feature; extrair para o local compartilhado apropriado quando surgir necessidade concreta de reutilização entre telas ou features.

Usar Angular standalone, OnPush, inputs e outputs tipados e projeção de conteúdo quando pertinente. Preservar semântica, teclado, foco, contraste, movimento reduzido, temas e responsividade. Separar apresentação de regras de negócio. Não criar abstrações especulativas nem um componente genérico com condicionais para cada tela. Não adicionar dependências sem justificativa.

## Critério de revisão

- Verificar se já existe componente que atende ao caso antes de criar outro.
- Confirmar que reutilizações identificadas no escopo usam o mesmo componente, com API pequena e responsabilidade clara.
- Validar os consumidores afetados nos testes e registrar alterações no Brain.

Exemplo vigente: `PainelComponent` centraliza a superfície, o título e a projeção de conteúdo de Tema, Animações e Restaurar. Estender componentes existentes com composição quando necessário, em vez de duplicar estilos e estrutura.

## Estilos por componente

As folhas próprias do projeto usam CSS moderno. Quando um componente precisar de estilos próprios, use `<nome>.component.css` na mesma pasta do template e da classe; não mantenha CSS inline estático. A configuração de geração Angular usa CSS por padrão. Referencie o arquivo com `styleUrl` e mantenha o encapsulamento padrão do Angular. Tokens, temas, utilitários compartilhados e regras que atravessam componentes pertencem às folhas globais CSS, com a ordem de cascata declarada em `angular.json`. Manter variáveis CSS para tokens dinâmicos e não substituir estilos de bibliotecas ou CSS compilado.

Ao mover uma regra existente, confira quem usa o seletor, incluindo conteúdo projetado, diálogos, popovers e gráficos. Valide a cascata e a interface renderizada nos dois temas e em tamanhos mobile e desktop antes de retirar a regra global. Faça a migração por componente quando houver uma razão concreta para isolar seus estilos. Use `:host` para o elemento do componente, não `::ng-deep` nem desativação de encapsulamento. O conteúdo projetado é estilizado pelo componente que o declara. Mantenha globais os contratos de botões, diálogos, tokens, temas, keyframes compartilhados, estilos de bibliotecas e utilitários usados por consumidores distintos. Não aumentar especificidade para mascarar conflito; verificar estilos computados antes/depois. `cash-modo-periodo` e `cash-data-icone` têm consumidores diretos no Dashboard e não devem ser isolados sem migrar todos os consumidores. O lote vigente está em [CASH-0085](../tarefas/CASH-0085.md).

`MenuAcoesComponent` (`app-menu-acoes`) centraliza ações contextuais com gatilho de reticências, popover nativo posicionado no viewport, nome acessível e retorno ao gatilho antes de disparar `selecionado`. A feature fornece `id`, `rotulo`, `acoes` tipadas e estado desabilitado; mantém regras de edição, exclusão e confirmações no consumidor. Usar para novas listas que precisem do mesmo menu, sem copiar markup. Diálogos focados e tabelas de dados usam `DialogoAdaptativoComponent` existente.

`FundoDialogoDirective` (`appFundoDialogo`, saída `cliqueFora`) centraliza a detecção de clique/toque no backdrop de diálogos nativos, incluindo o adaptativo, a central e os seletores. Não chama `close()` por conta própria: o consumidor mantém proteção de rascunhos, estado ocupado e ciclo de foco. Popovers nativos continuam usando o fechamento automático do navegador.

`SenhaBackupComponent` (`app-senha-backup`) compartilha os campos de criação e confirmação, visibilidade opcional e checklist de requisitos do backup manual, automático e cópias locais. Modo `existente` apresenta só o campo de desbloqueio, sem política de criação. Recebe IDs de campos e modelos tipados, não persiste dados nem executa criptografia. Validação de criação central no domínio de backup, aplicada também na operação.

`SenhaBackupComponent` passa a ser jornada compartilhada de proteção em duas etapas (uma para senha existente), com modelos de senha, entradas de título, ação, ocupação, erro e conclusão, saída de confirmar/fechar e projeção do resultado. Consumidores mantêm operações e arquivos. `DialogoAdaptativoComponent` oferece variante `jornada` e slot `[acoes-jornada]`, ações fora da região rolável, tela inteira no mobile com visualViewport e safe area, modal centralizado no desktop. Manter foco, cancelamento, limpeza de senha e compatibilidade anterior. Não reproduzir formulários de senha de backup em features.
