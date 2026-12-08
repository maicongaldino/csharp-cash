# Qualidade UX/UI
Qualidade visual e funcional integra o aceite de cada tarefa de UI. Planejar audiência, jornada, ação principal, estados e componentes antes do código. Usar Impeccable quando disponível para shape, critique, audit e polish conforme escopo. Revisar interface renderizada e corrigir problemas na própria tarefa.
- Hierarquia clara, linguagem natural, estados vazios, carregamento, erro, sucesso e prevenção de ações duplicadas.
- Formulários com validação acionável, preservação segura de dados e confirmação de operações destrutivas.
- Responsividade, teclado, foco, contraste e temas suportados.
- Evidências com dados fictícios; build, lint, testes, Axe quando possível.
- Registrar indisponibilidade de ferramentas e homologação pendente; não simular validações.
Auditoria global consolida jornadas, não substitui aceite individual.

## Avisos que ficam na central

Use `AvisoRecolhivelComponent` quando a pessoa puder consultar o mesmo aviso e suas ações depois na central. O componente recebe o elemento de destino e o rótulo da animação, apresenta os controles projetados e emite o recolhimento após cinco segundos visíveis. Hover, foco e aba oculta pausam esse tempo. Movimento reduzido recolhe sem deslocamento. O fluxo que usa o componente registra a notificação, controla leitura/dispensa e remove o componente ao receber o evento. Erros que pedem ação imediata continuam no fluxo próprio de feedback.
