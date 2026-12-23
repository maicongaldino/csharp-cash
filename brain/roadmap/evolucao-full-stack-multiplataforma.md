# C#ASH — Plano de implementação full-stack e multiplataforma

**17/12/2026 · Direção aprovada · Execução ainda não iniciada · Referência develop `8610e9c`**

**Objetivo.** Entregar uma única conta financeira em Web, Android e iOS, com atualização automática entre dispositivos e uso offline incremental no mobile. A primeira entrega preserva integralmente o produto atual enquanto separa o frontend. Não há autorização de produção, contratação ou alteração administrativa neste plano.

## Fontes de decisão

| Estado | Fonte canônica |
| --- | --- |
| Aprovada | [ADR-0005 — Monorepo, Angular autocontido, Capacitor e experiência](../decisoes/ADR-0005.md) |
| Aprovada | [ADR-0006 — Clean Architecture em quatro projetos, Minimal APIs .NET 10, autenticação obrigatória, Supabase Auth e PostgreSQL, Northflank e Cloudflare](../decisoes/ADR-0006.md) |
| Aprovada | [ADR-0007 — SignalR, Transactional Outbox, BackgroundService, offline e compatibilidade](../decisoes/ADR-0007.md) |
| Aprovada | [ADR-0008 — Nenhum banco ou backup anterior na nova aplicação](../decisoes/ADR-0008.md) |
| Proposta | [ADR-0009 — Estratégia de recuperação e tolerância a perda](../decisoes/ADR-0009.md) |
| Aprovada | [ADR-0010 — Autenticação híbrida, sessões e segurança multiplataforma](../decisoes/ADR-0010.md) |

As decisões aceitas orientam a arquitetura de destino. A [versão publicada](../INDEX.md) continua frontend local até a substituição correspondente. O registro de execução pertence às tarefas. Atualizar guias afetados no lote que alterar o comportamento. Não manter cópia deste plano no brainstorming, em docs ou nas instruções dos agentes.

## Sequência e dependências

| Lote | Entrega revisável | Tarefas na mesma PR | Pré-requisito | Dias úteis |
| --- | --- | --- | --- | ---: |
| A | Frontend autocontido e entrega equivalente | [CASH-0094](../tarefas/CASH-0094.md), [CASH-0095](../tarefas/CASH-0095.md), [CASH-0096](../tarefas/CASH-0096.md), [CASH-0097](../tarefas/CASH-0097.md) | Nenhuma decisão de backend, mobile ou RPO | 5–9 |
| B | Fundação .NET em quatro projetos e caracterização | [CASH-0098](../tarefas/CASH-0098.md), [CASH-0099](../tarefas/CASH-0099.md) | A | 11–20 |
| C | Casos de uso, Minimal APIs e tempo real | [CASH-0100](../tarefas/CASH-0100.md), [CASH-0101](../tarefas/CASH-0101.md) | B | 10–17 |
| D | Recuperação, transição Web e homologação | [CASH-0102](../tarefas/CASH-0102.md), [CASH-0103](../tarefas/CASH-0103.md), [CASH-0104](../tarefas/CASH-0104.md) | C | 15–26 |
| E | Capacitor e mobile online | [CASH-0105](../tarefas/CASH-0105.md), [CASH-0106](../tarefas/CASH-0106.md) | A para a prova, D para integrar | 10–18 |
| F | Consulta e inclusão offline | [CASH-0107](../tarefas/CASH-0107.md), [CASH-0108](../tarefas/CASH-0108.md) | E | 11–18 |
| G | Conflitos e versões instaladas | [CASH-0109](../tarefas/CASH-0109.md) | F | 7–12 |
| H | Qualificação e prontidão de distribuição | [CASH-0110](../tarefas/CASH-0110.md), [CASH-0111](../tarefas/CASH-0111.md) | G | 10–18 |

**Estimativa revisada de 79–138 dias úteis** de um desenvolvedor dedicado, sem filas de aprovação, hardware ou avaliação das lojas. A estimativa anterior (74–128) já incluía autenticação base. A estratégia híbrida acrescenta como hipótese 5–10 dias líquidos, distribuídos em B (+2–4: sessão e proteção), C (+0–1: dois mecanismos no hub), D (+2–3: proxy e antiforgery) e E (+1–2: integração mobile e testes cruzados); não somar novamente o esforço integral de autenticação. A separação dos projetos e seus testes já estava incluída em B. O escopo e a estimativa de A permanecem iguais. Reestimar após A e a prova nativa. Não planejar data de publicação por essa faixa.

- **A é exclusivo.** Uma branch, uma PR e um CI consolidado para CASH-0094 a 0097. Nenhum scaffold .NET, plugin, autenticação, proxy dinâmico, refatoração financeira, migração de banco, redesign ou troca de versão. Resolver alterações de caminhos em workflows dentro das permissões aplicáveis. Manter gates administrativos.
- **B e C** entregam a [arquitetura do backend](../decisoes/ADR-0006.md) na mesma sequência de PRs prevista. B estabelece a solução, os testes arquiteturais e a composição. C implementa as operações por funcionalidade e o despacho assíncrono no mesmo host. Ambos aceitam banco local descartável, identidade e dados sintéticos. A autenticação híbrida está aprovada; B deve qualificar sessão, rotação, chaves e revogação conforme ADR-0010 antes de C. Resolver fuso, escopo de receitas e isolamento no respectivo lote. Não bloquear A com essas escolhas.
- **D** ensaia recuperação e integra Web e API. Um ensaio local pode avançar com dados fictícios. Uma limitação de hospedagem ou RPO não comprovado deve permanecer registrada. Dados reais e produção dependem de objetivos aceitos e restauração demonstrada.
- **E** admite antecipar a prova CASH-0105 depois de A sem criar dependência para o backend. Se executada cedo, manter evidências na tarefa e agrupar a entrega no lote mobile. Não deixar uma branch de integração aberta durante outros lotes.
- **F a H** condicionam o uso offline à proteção por conta, ao tratamento da fila e à compatibilidade. Nenhuma operação de loja integra a autorização deste plano.

## Critérios comuns de execução

- [ ] Ao receber autorização de implementação, usar Superpowers executing-plans, ler as instruções e os documentos pertinentes, verificar branch, diff, dependências e condições da tarefa. Usar Gitmoji e branch numerada pelo primeiro ID do lote. Preservar alterações existentes.
- [ ] Registrar baseline e escrever o teste do comportamento antes da mudança. Verificar que falha pelo motivo esperado, implementar o mínimo e repetir o teste. Em movimentações sem mudança funcional, usar caracterização antes/depois e teste do novo layout. Trabalhar com dados fictícios.
- [ ] Executar testes direcionados a cada incremento. Revisar tipagem, componentes reutilizados, limites arquiteturais, código morto, segredos, formatação e documentação. Retirar dependência, configuração, caminho alternativo e teste sem finalidade no mesmo lote que substituir a responsabilidade. Não retirar compatibilidade ainda suportada.
- [ ] Em toda tarefa de interface seguir [qualidade UX/UI](../design-system/qualidade-ux-ui.md), Impeccable e validação renderizada com temas, responsividade, foco, movimento e métricas. Corrigir regressões no lote. Não transferir defeitos conhecidos à auditoria final.
- [ ] Consolidar commits coesos e evidências separadas por tarefa. Uma PR de trabalho para develop por lote. Rodar um CI completo sobre a candidata e reaproveitar somente evidências válidas para a árvore verificada. Mudança posterior, falha ou gate obrigatório exige nova verificação. Não enfraquecer os checks. Squash após revisão e aceite. Preservar merge commit em promoção e sincronização.
- [ ] Atualizar cada status apenas com evidência. Integração, homologação, contratação e publicação são eventos distintos. Manter [AGENTS.md](../../AGENTS.md) curto, apontando para as fontes no Brain quando a implementação atualizar o fluxo. Não duplicar regras ou criar documentação paralela.

## Foco de revisão

| Falha a provocar | Resultado obrigatório | Tarefa |
| --- | --- | --- |
| Checkout sem npm e sem Git ancestrais | Frontend instala, testa e compila isoladamente | CASH-0094 |
| Base master antiga, candidato novo ou metadados divergentes | Versão correta ou bloqueio explícito, sem ignorar caminhos críticos | CASH-0096 |
| Conexão PostgreSQL reutilizada após troca de usuário | Nenhum dado ou aviso de outra conta | CASH-0098 e CASH-0101 |
| Refresh concorrente, logout e reinício durante a rotação | Não reativar sessão revogada, manter sessão recuperável ou exigir reautenticação segura | CASH-0098 |
| Cookie direto no Northflank, header de proxy falsificado, CSRF e WebSocket de origem indevida | Rejeição; Bearer mobile válido permanece funcional, sem cache ou tokens nos logs | CASH-0101, CASH-0103 e CASH-0104 |
| Servidor restaurado após confirmação e fila local limpa | Troca de geração, preservação de evidências, perda medida e reconciliação | CASH-0102 e CASH-0107 |
| Cliente antigo offline, atualização interrompida e resposta perdida | Intenção local preservada, reenvio idempotente e rota de atualização | CASH-0108 a CASH-0110 |

## Entrega, custo e decisões futuras

Preservar o [fluxo de publicação](../infraestrutura/publicacao.md). Local com dados fictícios, homologação e produção com projetos Supabase, serviços Northflank, origens, callbacks, identificadores mobile e credenciais separados. Manter develop/master, release temporária, reserva de homologação e aprovação de produção. Não criar staging adicional.

- **Web.** Na transição autenticada, preservar o contrato de artefato da CASH-0096, PWA, integridade e cache. A [CSP atual](../../frontend/tools/publicacao/headers-seguranca.mjs) restringe connect-src à própria origem. Evoluir o Worker existente para proxy de mesma origem das rotas reservadas de auth, API e hubs conforme ADR-0010, sem lógica de negócio ou autenticação própria. Validar CORS mobile, origem WebSocket, antiforgery, confiança verificável do proxy e testes negativos de acesso direto. Preservar bytes do bundle com mapeamento público por hostname conhecido. Resolver headers por ambiente sem editar o candidato após a validação. Não incluir respostas financeiras em cache genérico.
- **Mobile.** Saída frontend/dist/csharp-cash-mobile independente, sem registro do Service Worker nem assets WASM desnecessários. Sincronizar esse bundle com Capacitor. Android em Linux e iOS em macOS com Xcode, assinatura isolada por ambiente, canais internos e TestFlight antes das lojas. Controlar versionCode e build iOS separadamente.
- **Backend.** Publicar somente Cash.Api com suas dependências em uma imagem imutável. Gerar script de migration revisado a partir de Cash.Infrastructure, com Cash.Api como projeto de inicialização. Promover por digest, aplicar expansão compatível antes da API, depois clientes. Remover contratos antigos só após tratar versões instaladas e filas pendentes. Verificar [conectividade Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres), TLS, região e pool inicial de 5–10 conexões por instância como hipótese. Validar [probes Northflank](https://northflank.com/docs/v1/application/observe/configure-health-checks).
- **CI.** Preservar os cinco workflows atuais até revisão autorizada. Combinar testes Angular, arquitetura, .NET, migrations, contratos e integração com builds por alvo. Registrar hashes, digest, schema e compatibilidade. Releases Web e API podem avançar sem nova publicação das lojas.
- **Observabilidade.** Acompanhar latência, 5xx, falhas de autenticação, conexões, egress, memória, pendências e conflitos. Usar correlação sem valores, descrições, tokens, backups ou dados reais nos logs.

| Referência pública consultada em 17/12/2026 | Consequência |
| --- | --- |
| [Supabase](https://supabase.com/pricing) Free com dois projetos ativos, 500 MB de banco por projeto, 5 GB de egress e pausa após uma semana de inatividade. Pro a partir de US$ 25/mês | Medir snapshots e tráfego. Prever [backup independente](https://supabase.com/docs/guides/platform/backups) no Free e [SMTP próprio](https://supabase.com/docs/guides/auth/auth-smtp) para e-mails externos |
| [Northflank](https://northflank.com/pricing) Sandbox com dois serviços, dois jobs e método de pagamento exigido | O [fornecedor desaconselha produção no Sandbox](https://northflank.com/docs/v1/application/billing/pricing-on-northflank). API pequena estimada em US$ 5–12/mês, sujeita a medição |
| [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) e [runners GitHub](https://docs.github.com/en/billing/reference/actions-runner-pricing) | Assets estáticos gratuitos. Verificar cobrança dos runners macOS e uso de Workers dinâmicos |
| [Google Play](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) US$ 25 uma vez e [Apple](https://developer.apple.com/programs/whats-included/) US$ 99/ano | Avaliar [teste fechado de 12 pessoas por 14 dias](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) se aplicável e [revisão Apple](https://developer.apple.com/app-store/review/guidelines/) sobre funcionalidade e exclusão de conta |

Estimativa de produção pequena de US$ 30–37/mês com um banco Pro e uma API, ou US$ 484–568 no primeiro ano incluindo as lojas. Exclui homologação paga, hardware Apple, SMTP, tráfego adicional, impostos, CI cobrado e backups extras. Piloto gratuito condicionado a elegibilidade. Revalidar preços e quotas antes de qualquer contratação.

O custo incremental da autenticação híbrida pode caber na capacidade existente, mas depende de invocações do Worker, consultas de sessão, Auth, conexões e armazenamento. Medir nos lotes B/D/E antes de aprovar contratação. Custo acima apenas para referência. Não inclui uma garantia de recuperação. Rever o orçamento com os ensaios da ADR-0009. Validar elegibilidade, regiões, SMTP, métodos de autenticação, prazo offline, plugin SQLite, versões de sistema, política de suporte e distribuição nas respectivas tarefas. RabbitMQ só volta à análise com necessidade concreta.

**Primeiro passo após autorização:** [CASH-0094](../tarefas/CASH-0094.md). A validação do Brain não constitui teste do futuro produto.
