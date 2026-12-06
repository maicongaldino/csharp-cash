# Navegação adaptativa — Amethyst Midnight

Aprovado pelo proprietário em 2026-12-06. Refinamento das tarefas CASH-0033 e CASH-0034; auditoria em CASH-0042. PR #22.

## Intenção e abordagens
A referência de fintech com navegação superior inspirou a opção 3 (menu agrupado e arredondado), enriquecida somente pela hierarquia e profundidade roxa da opção 2. Sidebar tradicional, rail e campo de pesquisa permanente foram descartados. O Dock inferior flutuante é uma alternativa escolhida pelo usuário; superior é o padrão. Não reorganizar o Dashboard nem modificar regras financeiras.

## Contrato de UX
- Desktop: cabeçalho em linha única, marca à esquerda, seis destinos centralizados, lupa, notificações e perfil à direita. Remover controle de recolher e sidebar desktop. Usar os ícones e nomes existentes.
- Estilo superior padrão: agrupamento arredondado, seleção roxa com indicador compartilhado animado, sem ocupar uma segunda linha. Dock alternativo: centralizado embaixo, rótulos acessíveis, destaque ativo, tooltips; reservar espaço suficiente para conteúdo e footer. Sem ampliação que mude a geometria dos alvos.
- Configurações > Aparência: seleção Superior/Dock persistida localmente, fallback Superior para ausência ou valor inválido; mobile ignora a preferência desktop. Não inventar perfil autenticado.
- Responsividade: preservar o menu inferior mobile existente (<768px). Desktop estreito reduz espaçamentos e, quando necessário, usa somente ícones com nomes acessíveis e tooltips. Referências iniciais: 768/1024/1280px; validar por largura útil, incluindo zoom e ultrawide. Nunca quebrar a linha, ocultar ações essenciais ou causar overflow global.
- Lupa sem campo permanente; popover não modal ancorado à ação, sem backdrop ou bloqueio da página. Ctrl/Cmd+K posiciona foco no campo; preservar sinônimos/acentos, escopo de páginas, setas, Enter, Escape, clique fora, ausência de resultados e retorno de foco. Não interceptar edição ou modais existentes. Sem dados financeiros nos resultados.
- Perfil local: menu não modal com aparência (Claro/Escuro via TemaService), acesso às Configurações e Sobre; manter informações de armazenamento local. Tema deixa de ser ação independente no desktop. No mobile preservar navegação inferior e acesso ao tema.
- Motion: indicador 220ms, hover 120ms, busca 180ms entrada/140ms saída, troca de página 160ms somente sem bloquear interação, troca de estilo até 350ms. Respeitar prefers-reduced-motion, manter foco visível e não acrescentar dependências.
- Temas claro/escuro, português brasileiro, seis rotas atuais, histórico e links diretos, PWA offline-first, versão/footer e notificações preservados. Não publicar produção, alterar banco ou dados financeiros.

## Aceite
320, 390, 768, 1024, 1280, 1440, 2560, 3440px e zoom 200%; paisagem móvel; ambos os temas e estilos desktop. Evidência renderizada com dados fictícios, sem sobreposição ou quebra do cabeçalho. Testar preferência em reload, teclado, Escape, clique fora, foco, sem resultados, modais, rota e PWA em raiz/subdiretório. Code review e CI completos antes de integração. Homologação humana separada. Não declarar aprovação visual ou testes sem evidências.
