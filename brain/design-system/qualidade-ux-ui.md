# Qualidade UX/UI
Qualidade visual e funcional integra o aceite de cada tarefa de UI. Planejar audiência, jornada, ação principal, estados e componentes antes do código. Usar Impeccable quando disponível para shape, critique, audit e polish conforme escopo. Revisar interface renderizada e corrigir problemas na própria tarefa.
- Hierarquia clara, linguagem natural, estados vazios, carregamento, erro, sucesso e prevenção de ações duplicadas.
- Formulários com validação acionável, preservação segura de dados e confirmação de operações destrutivas.
- Responsividade, teclado, foco, contraste e temas suportados.
- Evidências com dados fictícios; build, lint, testes, Axe quando possível.
- Registrar indisponibilidade de ferramentas e homologação pendente; não simular validações.
Auditoria global consolida jornadas, não substitui aceite individual.

## Avisos que ficam na central

Use `AvisoRecolhivelComponent` quando a pessoa puder consultar o mesmo aviso e suas ações depois na central. O componente recebe o elemento de destino, apresenta os controles projetados em uma superfície flutuante no canto inferior direito e emite o recolhimento após cinco segundos visíveis. O próprio aviso percorre o trajeto até o destino em 1.000 ms, com elevação, curva suave, redução progressiva e opacidade até a chegada. O destino recebe um pulso único de 360 ms quando o contador é atualizado; não reservar espaço no fluxo nem substituir o conteúdo por uma cópia. No mobile, manter o aviso acima da navegação. Hover, foco e aba oculta pausam esse tempo. Movimento reduzido recolhe sem deslocamento. O fluxo que usa o componente registra a notificação, controla leitura/dispensa e remove o componente ao receber o evento. Erros que pedem ação imediata continuam no fluxo próprio de feedback.

## Preferência global de movimento

Decisão aprovada pelo proprietário: em Configurações → Aparência → Animações da interface, oferecer Seguir o sistema (padrão), Completas (escolha explícita, inclusive quando o dispositivo solicita redução) e Reduzidas. Explicar o efeito de cada opção e informar o modo efetivo. Persistir somente a escolha visual local em `cash.ui.movimento`; ausência, valor inválido ou falha de armazenamento não impedem o uso. O `MovimentoService` acompanha a preferência do dispositivo em tempo real, expõe o modo efetivo por sinal e sincroniza `data-movimento` no documento. CSS usa o atributo; Web Animations, gráficos e rolagem consultam o serviço. Não consultar `prefers-reduced-motion` diretamente em componentes novos. Antes de inicializar o serviço, CSS respeita a preferência do sistema. No modo reduzido, retirar movimento não essencial e conservar estados, feedback textual, foco e destino das ações. Sem mudanças no banco ou backup financeiro.

## Painéis reutilizáveis

Para novos grupos de conteúdo com título de segundo nível, usar `PainelComponent` (`app-painel`, `titulo` obrigatório, projeção de conteúdo). O host utiliza `cash-panel`, a superfície semântica já existente, com padding, borda e raio compartilhados. Não recriar estilos de card nas features; manter agrupamentos de formulário semânticos no conteúdo projetado. A adoção inicial é Aparência e Restaurar, sem reescrever painéis especializados ou outros fluxos fora do escopo.

## Reutilização obrigatória entre telas

É obrigatório compartilhar componentes com reutilização prevista ou identificada em outra tela ou feature. Consultar os componentes existentes primeiro; extrair duplicações relacionadas ao escopo e reutilizar a mesma implementação. A localização, contratos e critérios de revisão estão no [guia de componentes](componentes.md). A regra não exige abstrair elementos exclusivos nem antecipar reutilização hipotética.

## Organização sem accordions por padrão

Preferir conteúdo essencial visível, painéis compartilhados e abas para alternar visões equivalentes. Ações contextuais devem usar menus, e fluxos que exigem atenção ou confirmação devem usar diálogos adaptativos. Não usar accordions como solução automática de composição. Preservar alternativas textuais e acessibilidade; substituir expansões restantes de acordo com sua função. Preferências permanentes ficam em Configurações. A central usa painel lateral desktop e bottom sheet mobile, lista de cartões de notificações e filtros Todas, Não lidas e Histórico, com atalho para Configurações → Notificações. Não misturar histórico com avisos ativos.

Refinamentos de CASH-0071: menu contextual de Fixos não expande a linha; redefinição de proteção do backup exige confirmação explícita em diálogo adaptativo, não recupera senha anterior e conserva arquivos; gráficos apresentam alternativa tabular em diálogo próprio com cabeçalhos semânticos e retorno de foco. A regra não remove conteúdo essencial nem elimina edições protegidas de formulários.

## Fechamento de diálogos e offcanvas

Diálogos e offcanvas devem permitir fechamento por clique/toque no fundo, além de Escape e do botão de fechar. Reutilizar a diretiva `FundoDialogoDirective`; o gesto deve começar e terminar fora, sem atravessar a área interna. Encaminhar a solicitação ao mesmo fluxo de fechamento, respeitando operações em curso e confirmação de descarte de rascunhos; clicar fora de uma confirmação equivale a cancelar, nunca confirmar.
Preservar a restauração de foco e o movimento reduzido. Áreas de conteúdo rolável sem controles, como a tabela dos gráficos, devem permitir foco e rolagem pelo teclado (opção `corpoFocavel` de `DialogoAdaptativoComponent`).

## Jornadas focadas de proteção

Configurações de backup exibem ações concisas; a criação de senha usa diálogo adaptativo em duas etapas com progresso, requisitos, confirmação e ciência explícita, ação persistente e conclusão com download. Desbloquear uma proteção existente exige apenas a senha original. No desktop, modal centralizado; no mobile, tela imersiva com região rolável, rodapé separado e ajuste ao teclado via visualViewport quando disponível. Respeitar movimento reduzido, alvos de toque, foco, cancelamento, erros e proteção em curso. Não exigir a nova política ao desbloquear/restaurar senhas antigas. O protótipo foi aprovado; o comportamento do teclado físico ainda precisa de validação.

## Refinamento mobile-first da inteligência financeira

Contrato do lote CASH-0086–0091: alvos principais e menus com objetivo de 48 CSS px no celular (WCAG 2.2 AA exige 24 CSS px ou exceções; manter mínimos existentes e aumentar onde cabe), texto de leitura com hierarquia clara, contraste normal 4,5:1, texto grande 3:1 e controles essenciais 3:1. Garantir foco visível e não encoberto, 200% de ampliação e reflow a 320 CSS px, sem depender de cor, hover ou gesto. Separar cenário hipotético da edição real; manter alternativa numérica ao slider, alternativa textual dos gráficos e consulta de qualquer data do mapa. Usar menu compartilhado para ações de linha; não mudar a navegação superior/inferior aprovada. Inspeção física em Safari/iOS/VoiceOver e Android/TalkBack permanece parte da revisão manual; emulação não equivale a dispositivo real.
