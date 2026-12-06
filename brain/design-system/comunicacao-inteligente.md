# Comunicação inteligente — Amethyst Graphite

## Intenção
Ajudar a pessoa a entender o que aconteceu, o que importa e o que pode fazer a seguir. Tom humano, direto, respeitoso e não julgador. Modo Operate: agilidade e confiança antes de decoração. Requisitos aprovados para planejamento; nenhuma implementação nesta revisão.

## Contrato de linguagem e apresentação
- Sucesso rotineiro breve após confirmação da gravação; erro explica operação, causa quando conhecida e recuperação possível. Não prometer preservação de dados se ela não for garantida.
- Toast para confirmação transitória; inline para campo/ação; banner para condição persistente; diálogo apenas quando consequência exige confirmação; insight contextual no Dashboard; central para histórico relevante. Progresso verdadeiro e localizado, sem espera artificial.
- Exemplo: "Transação registrada!" / "Não conseguimos salvar sua transação. Seus dados continuam no formulário." (somente se preservados). "O pagamento desta conta ainda não foi registrado." Não afirmar inadimplência real.
- Estados vazios distintos: primeiro uso, filtro, ausência de dados, falha; ação seguinte clara. Rótulos permanentes e linguagem consistente pt-BR.
- Prioridade crítica, atenção, informação, sucesso; limitar a quantidade simultânea. Sem sons, confetes frequentes, popups automáticos ou avisos repetidos. Aria-live educado para informação e assertivo somente quando urgente; sem roubar foco.
- Movimento explica mudança; 150–250 ms como referência, reduced-motion respeitado; sem bloqueio global de operações rotineiras.

## Insights e central
"Seu momento financeiro": até três informações prioritárias como proposta inicial. Usar Signals e dados confirmados; regras puras, relógio injetável, centavos e datas locais. Atualizar após mudanças confirmadas, abertura/retorno à aplicação e virada relevante sem polling desnecessário. Comparar períodos equivalentes e omitir percentual quando base ausente/zero. Mostrar fatos registrados, não previsões sem dados.
- Vencimentos: considerar vigência, pagamento registrado, calendário e data local; agrupar próximos sete dias quando útil.
- Cartões: uso do limite somente se a base permitir cálculo correto; metas: progresso com denominador positivo, celebração por conquista sem repetição na reabertura.
- Backup: última confirmação real, não tentativa; offline: distinguir disponibilidade local de falha de armazenamento; atualização PWA: somente quando detectada.
- Notificação histórica não é condição ativa. Leitura não resolve condição. Chave estável por tipo, entidade e período; validade, resolução, deduplicação, retenção limitada, preferências locais. Não duplicar dados financeiros em metadados; definir persistência e isolamento após restauração antes de implementar. Não há push nem execução garantida com app fechado.
- Ações levam a rotas/contextos existentes; nenhuma ação destrutiva direta. Se fonte insuficiente, omitir insight. Sem IA generativa, telemetria ou servidor.

## Aceite e testes
Funções puras e casos de fronteira, ano bissexto, mês anterior vazio, limite/meta zero, alteração/exclusão, dupla submissão, falha de gravação, reabertura, deduplicação, expiração, restauração, offline, foco e leitores de tela. Validar dados fictícios e textos longos. Inspecionar mobile, desktop e ultrawide; homologação humana separada.

## Referências internas
[DESIGN](../../DESIGN.md) · [Qualidade UX/UI](qualidade-ux-ui.md) · [CASH-0043](../tarefas/CASH-0043.md) · [CASH-0044](../tarefas/CASH-0044.md) · [CASH-0045](../tarefas/CASH-0045.md) · [CASH-0046](../tarefas/CASH-0046.md) · [CASH-0047](../tarefas/CASH-0047.md).
