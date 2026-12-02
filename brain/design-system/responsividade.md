# Responsividade

Estrutura mobile-first: navegação em três colunas até 639 px, seis a partir de 640 px e cabeçalho horizontal a partir de 1024 px. Links e botões principais com altura mínima de 44 px. Container fluido com margem interna responsiva e largura máxima de 112rem para ultrawide, sem esticar conteúdo indefinidamente. Notificações limitadas à largura disponível.

Matriz de smoke: 320, 390, 768, 1440 e 2560 px; checar seis links, rota ativa e limites dos links. Registrar largura total do documento para diagnóstico; overflow de cada feature deve ser tratado em sua tarefa. Validar zoom, teclado, gráficos, tabelas, conteúdo longo e dispositivos reais separadamente.

Evidência CI 46931197271: matriz ampliada para seis rotas e seis larguras (320/390/768/1440/2560/3440 px), raiz e subdiretório, 72/72 cenários aprovados offline. Verifica overflow do documento, título, rota ativa, dimensões da marca SVG e ajuste de canvases. Não substitui avaliação visual humana, testes de conteúdo extremo ou auditoria completa de acessibilidade. Job global falhou apenas na formatação Prettier do adaptador Apex; correção exclusivamente de formatação aplicada.
