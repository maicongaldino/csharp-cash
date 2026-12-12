# Lote — Auditoria integral, confiabilidade e limpeza

Aprovado pelo proprietário em 2026-12-07. Base develop d7660da; CI 47750834268 e CD 47751396460 aprovadas. Executar em lotes coerentes, uma PR por lote; preservar dados, Obsidian Violet, mobile/desktop/ultrawide, arquitetura e segurança. Produção não autorizada.

## Plano
- [ ] [CASH-0060 — Corrigir cadastro e validação de formulários](../tarefas/CASH-0060.md): Padronizar data civil e catálogo de categorias; validar texto normalizado, valores e datas no formulário e no domínio; mensagens acionáveis. Testar primeiro uso, fuso, espaços, valores extremos e erros.
- [ ] [CASH-0061 — Integridade das regras financeiras no SQLite](../tarefas/CASH-0061.md): Migration transacional, validar datas e textos, limites monetários e unicidade de pagamentos por competência. Detectar conflitos preexistentes sem apagar registros; rollback testado.
- [ ] [CASH-0062 — Compatibilidade e recuperação de backups](../tarefas/CASH-0062.md): Aceitar versões anteriores reconhecidas, migrar cópia temporária, verificar schema e semântica, preservar banco atual antes de restaurar. Rejeitar versões futuras; testar restauração e falhas.
- [ ] [CASH-0063 — Arquivar cartões e preservar histórico](../tarefas/CASH-0063.md): Arquivar em vez de excluir cartão usado; manter identificação histórica e excluir de novas opções. Tratar referências existentes e reativação; sem apagar registros.
- [ ] [CASH-0064 — Revisar recorrência de gastos fixos](../tarefas/CASH-0064.md): Definir competência inicial e final, data real de pagamento separada da competência e preservação histórica. Definir migração sem inventar datas antigas; testar duplicidades e vencimentos.
- [ ] [CASH-0065 — Endurecer CSP e headers Cloudflare](../tarefas/CASH-0065.md): Auditar dependências reais e conexões; headers HTTP CSP, frame-ancestors, nosniff, referrer e permissions. Validar Angular, gráficos, SQLite WASM e offline antes de publicar.
- [ ] [CASH-0066 — Proteger armazenamento local](../tarefas/CASH-0066.md): Diagnosticar persistência OPFS, quota e espaço; solicitar persistência mediante fluxo claro; informar último backup confirmado e limitações do navegador.
- [ ] [CASH-0067 — Acessibilidade de formulários e componentes](../tarefas/CASH-0067.md): Associar rótulos, nomes e erros ao controle real; preservar atalhos e colagem monetária, foco e calendário. Testar teclado, composição e leitores de tela.
- [ ] [CASH-0068 — Auditoria WCAG 2.2 AA e axe-core](../tarefas/CASH-0068.md): Avaliar axe-core integrado ao runner atual, contraste, zoom, reflow, toque, foco e alternativas textuais de gráficos. Registrar testes manuais pendentes e falsos positivos.
- [ ] [CASH-0069 — Consistência dos indicadores financeiros](../tarefas/CASH-0069.md): Distinguir orçamento de referência, movimentação efetiva, previsão e comparação mensal. Decidir suporte a receitas com proprietário antes de alterar regra de produto.
- [ ] [CASH-0070 — Modo de privacidade global](../tarefas/CASH-0070.md): Propagar preferência de ocultação para valores financeiros, notificações e gráficos, inclusive texto acessível; não confundir com autenticação.
- [ ] [CASH-0071 — Refinar UX/UI das seis telas](../tarefas/CASH-0071.md): Refinar jornadas existentes preservando Obsidian Violet, desktop, ultrawide e mobile. Validar renderização e interações, sem redesign gratuito.
- [ ] [CASH-0072 — Preservar rascunhos e salvar com segurança](../tarefas/CASH-0072.md): Evitar perda de rascunho em navegação/atualização; reduzir gravações intermediárias com flush seguro e feedback de erro.
- [ ] [CASH-0073 — Benchmark e consultas em grande volume](../tarefas/CASH-0073.md): Medir 1k/10k/50k/100k registros fictícios, respeitando limites de backup; usar SQL, índices e paginação somente com evidência.
- [ ] [CASH-0074 — Refatorar responsabilidades e nomenclatura](../tarefas/CASH-0074.md): Separar responsabilidades e estilos onde necessário, padronizar nomes e remover supressões corrigindo causas, sem abstrações excessivas.
- [ ] [CASH-0075 — Ampliar e organizar testes](../tarefas/CASH-0075.md): Cobrir regressões de domínio, descoberta de suites, integração de UI e cenários de falha; manter CI sem redundâncias.
- [ ] [CASH-0076 — Compatibilidade de navegadores e PWA](../tarefas/CASH-0076.md): Validar Chrome/Edge, Firefox e Safari suportados, instalação, permissões, atualização, armazenamento e backup; declarar limitações reais.
- [ ] [CASH-0077 — Revisão final e homologação](../tarefas/CASH-0077.md): Revisão consolidada, regressões, evidências reais em develop e Cloudflare. Proteções administrativas e produção exigem autorização específica.
- [ ] [CASH-0078 — Remover arquivos e componentes órfãos](../tarefas/CASH-0078.md): Confirmar referências estáticas, templates, testes e entradas indiretas; remover modelos sem uso, SCSS desconectado e componente antigo. Preservar dados, migrations e PWA.
- [ ] [CASH-0079 — Limpar dependências e imports](../tarefas/CASH-0079.md): Avaliar Material/CDK, tema antigo e dependências não utilizadas. Atualizar lockfile por npm confiável, medir bundle e verificar UI, auditoria e peer dependencies.
- [ ] [CASH-0080 — Eliminar CSS e animações obsoletos](../tarefas/CASH-0080.md): Inventariar seletores, variáveis e keyframes; preservar classes dinâmicas e estados; medir regressão visual antes/depois, nos dois temas.
- [ ] [CASH-0081 — Limpar scripts e configurações legadas](../tarefas/CASH-0081.md): Revisar spike SQLite histórico, migração Angular, aliases npm e assets inexistentes. Preservar evidências no Brain/Git, scripts de release, testes e migrations reais.
- [ ] [CASH-0082 — Detectar código morto automaticamente](../tarefas/CASH-0082.md): Avaliar Knip ou equivalente com entradas Angular, Worker, testes e scripts; registrar falsos positivos e baseline, sem exclusão automática nem checks frágeis.
- [ ] [CASH-0083 — Consolidar documentação ativa](../tarefas/CASH-0083.md): Consolidar instruções vigentes e arquivar decisões históricas sem apagar evidências; conferir links, tarefas e comandos.

## Ordem de execução
1. Limpeza conservadora e correções simples (CASH-0078, incremento CASH-0060). Não alterar schema nem dependências neste primeiro lote.
2. Integridade de domínio, migrations e backups compatíveis; revisar arquivamento e recorrências sem perda de dados.
3. Segurança, armazenamento, acessibilidade e experiência; decisões de receita e regras históricas antes de alterar produto.
4. Dependências, CSS, scripts, benchmark, refatorações e documentação. Gerar lockfile autêntico pelo npm; não remover entradas transitivas por edição manual. Medir e validar antes/depois.
5. Auditoria final e homologação. Não repetir CI/CD sem necessidade; manter gates existentes.

## Evidências e limitações
Revisão estática dos arquivos relevantes; 112 TypeScript, templates e testes revisados para candidatos a remoção. Não equivale a análise automatizada integral do grafo. Não apagar artefatos históricos, migrations ou scripts de operação somente por ausência de import. Impeccable não executado neste incremento; validar UI no runner real. Nenhum dado real nos testes. O primeiro lote permanece pendente de CI.

## Incremento 1 integrado
PR #30 em 40e8e3c; CI 47754615505 (188 testes, 114 cenários, 36 hashes PWA, zero achados npm) e CD 47755116389 aprovadas; recibo 16032245310. CASH-0078 homologada. CASH-0060 primeiro incremento aprovado. Próximo grupo: validações, schema v2 e restauração v1 (CASH-0060/0061/0062); branch feature/CASH-0061. Sem perda automática de registros; banco legado inválido exige recuperação assistida. CI pendente. Arquivamento de cartões e regras históricas de recorrência em lotes seguintes.

## Incremento 2 integrado
PR #31 integrada em 0cbb5e1, CI 47759992244 aprovada (197 testes, 114 cenários, 36 hashes PWA, zero achados npm); CD 47760336245 aprovada, artefato reutilizado e recibo 16034340843. Concorrência entre abas, rollback real, restauração v1 e PWA offline confirmados.
CASH-0061/0062 homologadas; validações de CASH-0060 integradas, acessibilidade/fuso real pendentes. Incremento 3 (CASH-0063 e parte de CASH-0064) implementa arquivamento, reativação e vigência inicial conhecida, schema v3 preservando migrations 1 e 2. Histórico de alterações e data efetiva/competência independente ficam no próximo incremento; sem inventar datas legadas. CI pendente.

## Incremento 3 — Continuidade na PR #32
CI 47762044178 aprovada para arquivamento de cartões e vigência inicial (commit e565235). Por decisão do proprietário, manter a PR #32 e seguir no mesmo lote, sem merge intermediário. Segundo incremento CASH-0064: competência explícita e data efetiva separadas (schema v4), sem reescrever legados; testes novos pendentes de CI. Versionamento das condições históricas continua pendente. Não publicar produção.

## Fechamento v1 aprovado — 2026-12-07
CI #231 (47818673729, 795f68d) confirmou 216 testes, 36 hashes PWA, zero achados npm, CSP online/offline e reajuste preservando condições anteriores. PR #32 continua aberta, sem integração ou homologação do incremento. Congelar escopo funcional; priorizar proteção de dados (CASH-0066 e ADR-0004), indicadores coerentes, privacidade, rascunhos, acessibilidade, compatibilidade, limpeza conservadora e revisão final. Não expandir para backend, autenticação, sincronização ou banco remoto na v1. Manter cinco cópias automáticas por pasta opcional e backups externos cifrados, sem bloquear uso. Economizar CI com lotes maiores, sem enfraquecer checks. Publicação v1.0.0 ainda depende de autorização explícita e homologação.
