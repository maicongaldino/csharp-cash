# C#ASH — Amethyst Graphite

Proposta aprovada pelo proprietário para o próximo lote CASH-0032 a CASH-0041 após a integração do portfólio. Implementação ainda não iniciada; não representa a interface vigente. Interface de operação financeira pessoal, local-first, com prioridade para leitura, confiança e agilidade. Não é uma landing page.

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

Detalhes, exemplos, estados, regras de interação e aceite em [Amethyst Graphite](brain/design-system/amethyst-graphite.md). Sequência e contrato em [lote CASH-0032–0041](brain/roadmap/lote-amethyst-graphite.md). As imagens conceituais não são evidências de implementação.
