# Publicação — guia operacional vigente

Atualizado em 2026-12-17. O Gitflow simplificado da [CASH-0093](../tarefas/CASH-0093.md) está operacional desde a v1.1.1. A versão pública atual é [v1.1.2](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.2). O [manual histórico da v1.1.0](https://github.com/maicongaldino/csharp-cash/blob/84f9155c751aaaddaf1dc0a249db4c1a3aa48e1e/brain/infraestrutura/publicacao.md) permanece disponível para auditoria; os inputs e procedimentos antigos não se aplicam ao novo CD.

## Ambientes e responsabilidades

| Ambiente | Origem | Gatilho | Acesso |
| --- | --- | --- | --- |
| Local | localhost:4300 | npm --prefix frontend start | Desenvolvimento com dados fictícios |
| Homologação | develop ou release/vX.Y.Z | CD automático ou recuperação manual | https://csharp-cash-homologacao.baseweb.workers.dev/ |
| Produção | master (branch padrão) | Merge de release validada, aprovação humana do Environment | https://csharp-cash.baseweb.workers.dev/ |

Não há staging. A aplicação é estática, local-first e offline-first; cada origem tem seu banco SQLite/OPFS. Deploy não transfere dados entre ambientes. Não usar dados financeiros reais em homologação, screenshots, logs ou artefatos.

```mermaid
flowchart TD
    A[PR de trabalho] --> B[CI obrigatória]
    B --> C[Merge develop]
    C --> D[CD homologação contínua]
    C --> E[Preparar release manual]
    E --> F[release/vX.Y.Z]
    F --> G[CI e CD da release]
    G --> H[Recibo e galeria]
    H --> I[PR release para master]
    I --> J[Merge commit]
    J --> K[CD produção prepara candidato]
    K --> L[Aprovação Environment producao]
    L --> M[Deploy e verificação HTTPS]
    M --> N[Tag e GitHub Release]
    N --> O[PR de sincronização]
    O --> P[CI e merge commit em develop]
    P --> D
```

Workflows ativos: [CI](https://github.com/maicongaldino/csharp-cash/actions/workflows/ci.yml), [CD de homologação](https://github.com/maicongaldino/csharp-cash/actions/workflows/cd-homologacao.yml), [Preparar release](https://github.com/maicongaldino/csharp-cash/actions/workflows/preparar-release.yml), [CD de produção](https://github.com/maicongaldino/csharp-cash/actions/workflows/validar-release.yml) e [Auditoria de histórico Git](https://github.com/maicongaldino/csharp-cash/actions/workflows/auditoria-historico.yml). CodeQL e Dependabot são serviços de segurança do GitHub. Ver [inventário e histórico](ci-cd.md).

## 1. Publicar em homologação

1. Crie branch de trabalho a partir de develop; abra PR para develop. Revise o diff e aguarde checks, incluindo Validação da aplicação.
2. Use squash merge de trabalho comum; sincronizações de release usam merge commit. O push inicia CD automaticamente.
3. Sem release ativa e com master publicada/versão sincronizada, o CD reaproveita o candidato aprovado da PR quando comprova origem, árvore, hashes e identidade. Se não puder comprovar, executa CI completa. Durante release ativa, o Worker fica reservado a ela; develop continua recebendo PRs, mas não deve publicar.
4. Confirme o sucesso de Publicação de homologação na Cloudflare, verificação HTTPS/SPA/PWA/arquivos e upload do recibo. Um job ignorado por reserva não comprova deploy.
5. Faça o aceite funcional da alteração e, quando aplicável, teste migração/recuperação em perfil descartável com backup externo. Ver [compatibilidade e rollback](compatibilidade-e-rollback.md).
6. Para recuperação manual, escolha o CD na branch elegível; forcar_ci=false reutiliza candidato comprovado, true força CI completa. Não faça isso rotineiramente nem execute em branch obsoleta.

### Configuração administrativa vigente

| Escopo | Nome | Finalidade |
| --- | --- | --- |
| Repository variable | CASH_DEPLOY_HOMOLOGACAO | Habilitar homologação |
| Repository variable | CASH_DEPLOY_PRODUCAO | Interruptor geral de produção |
| Repository variable opcional | CASH_HOMOLOGACAO_SUBDOMINIO | Subdomínio padrão baseweb |
| Repository variable opcional | CASH_PRODUCAO_SUBDOMINIO | Subdomínio padrão baseweb |
| Repository secret | CLOUDFLARE_ACCOUNT_ID | Conta Cloudflare |
| Environment secret homologacao | CASH_TOKEN_HOMOLOGACAO_AMBIENTE | Credencial exclusiva de homologação |
| Environment secret producao | CASH_TOKEN_PRODUCAO_AMBIENTE | Credencial exclusiva de produção |

Os dois interruptores permanentes permanecem habilitados em operação normal. A flag temporária foi retirada após a v1.1.2. Não registrar valores de secrets.

O Environment producao exige revisores obrigatórios e política de branch exclusivamente master, comprovados pelo preflight da execução de produção da v1.1.1. O proprietário é o mantenedor e pode aprovar a própria publicação; manter bypass administrativo desabilitado conforme orientação. Não usar PAT amplo. Em Settings > Actions > General, permitir que GitHub Actions crie PRs; o workflow não aprova PRs nem dispensa checks. PR gerada pelo bot pode precisar de autorização de CI. Preservar regras de branch, forks sem secrets, e permissões mínimas.

### GitHub Environment de homologação

O proprietário configurou as regras develop e release/v*, sem revisores ou espera, bypass desmarcado, e o secret CASH_TOKEN_HOMOLOGACAO_AMBIENTE. Token de conta Cloudflare Individual Workers Editor restrito ao Worker csharp-cash-homologacao. Não há novo Worker nem staging. A seleção comprova reserva e ponta antes do Environment; o job revalida sob concorrência e falha sem recibo se perder elegibilidade. CD automático com URL do Worker; não usar Environment em CI.

O Environment homologacao foi integrado pela [PR #79](https://github.com/maicongaldino/csharp-cash/pull/79) em `5962f5e6c33204fdfcbf8664e201ffe5a5982313`. [CI 49947799366](https://github.com/maicongaldino/csharp-cash/actions/runs/49947799366): 308 testes e 144 combinações responsivas aprovados. [CD 49953577437](https://github.com/maicongaldino/csharp-cash/actions/runs/49953577437): publicação real em develop na primeira tentativa com o novo token, sem aprovação manual, verificação HTTPS/SPA/PWA/WASM e recibo 17070508581; candidato 17070243953, versão Cloudflare `814a2766-822f-44d6-b841-31cda5cf29de`. O conector não permite consultar diretamente os deployments ou secrets; as evidências são os logs, artefatos e capturas do proprietário.

O proprietário removeu os dois secrets legados CLOUDFLARE_API_TOKEN_HOMOLOGACAO e CLOUDFLARE_API_TOKEN_PRODUCAO do repositório, conforme captura administrativa. Permanecem CLOUDFLARE_ACCOUNT_ID no repositório e os dois tokens nos respectivos Environments. A revogação dos tokens antigos na Cloudflare ainda não foi confirmada; identificar cada token inequivocamente antes de revogá-lo. Não reexecutar workflows históricos que dependam dos secrets removidos. A regra release/v* foi validada na v1.1.2 pelo CD 49961020384.

### Retirada da flag temporária de release

A v1.1.1 comprovou o Gitflow protegido. O proprietário autorizou em 2026-12-16 retirar CASH_FLUXO_RELEASE_V2 do código, sem remover o controle administrativo CASH_DEPLOY_PRODUCAO. O novo workflow usa somente esse interruptor para habilitar a validação do Environment, publicar, revalidar após aprovação e registrar a release. Continuam obrigatórios a origem em master, CodeQL, recibo, galeria, igualdade de árvore, proteção do Environment producao e aprovação humana, integridade, verificação de ponta e sincronização.

**Transição encerrada em 2026-12-17:** após publicação, registro, sincronização e CD final da v1.1.2, o proprietário confirmou a exclusão de CASH_FLUXO_RELEASE_V2 do GitHub. Os workflows de ambas as branches permanentes não dependem mais dela. Não reexecutar workflows históricos dependentes da flag removida. Os interruptores permanentes CASH_DEPLOY_HOMOLOGACAO e CASH_DEPLOY_PRODUCAO continuam em true durante operação normal; false suspende o respectivo fluxo.

## 2. Preparar a próxima versão

A publicação em produção requer autorização específica. Escolha patch/minor/major conforme SemVer; auto sugere pelo histórico e exige decisão explícita se ambíguo. Analise compatibilidade e recuperação independentemente de SemVer. Antes de preparar, confirme que não há outra release ativa, que master corresponde à última tag/release publicada e que develop contém o histórico e versão estável.

Em Actions > Preparar release > Run workflow:

- Branch develop.
- incremento: auto, patch, minor ou major.
- criar_pr=false: apenas ensaio e proposta arquivada. criar_pr=true: cria release/vX.Y.Z a partir de develop, com versão/changelog, dispara explicitamente o CD da release e tenta abrir PR para master.

Revise frontend/package.json, frontend/package-lock.json e CHANGELOG.md; versionamento não muda dependências. Se branch já existir, não recrie a release. Se apenas a abertura de PR falhar, recupere a existente ou abra PR release → master manualmente, sem repetir CD bem-sucedido. Se CD não iniciar, execute manualmente na release com forcar_ci=true. O job do bot pode exigir configuração de criação de PR e autorização da CI.

### 3. Promover para master

Estabilize a release por PRs para a branch temporária. O CD da candidata reserva o Worker, gera galeria e publica os bytes aprovados, arquivando candidato, galeria e recibo. Qualquer alteração de SHA exige nova homologação. Confira a CI integral, CodeQL quando aplicável, evidência de deploy real, hashes, versão, árvore e notas. A PR de promoção exige igualdade de árvore e prova da homologação/galeria antes do merge.

Integre por merge commit, nunca squash/rebase, para preservar a ancestralidade. Não integrar se a versão anterior não estiver publicada. A exclusão automática de release após merge não libera homologação até a publicação e sincronização.

### 4. Validar e publicar

O push em master inicia CD — Produção Cloudflare automaticamente. O workflow localiza o candidato pelo SHA da PR de release, verifica CodeQL da master, recibo, identidade, versão, árvore, hashes e galeria. Não há campo de ID de homologação nem versão digitada; não há recompilação/captura no CD de produção.

Confira o resumo da preparação e a release autorizada. Quando o job estiver aguardando Review deployments, selecione producao e Approve and deploy. Não aprovar candidato diferente, expirado ou obsoleto. O job revalida proteção, ponta e integridade após aprovação, publica os mesmos bytes homologados e verifica HTTPS, SPA, cache e arquivos PWA. O job seguinte registra tag e release com ZIP, SHA256SUMS.txt e três PNGs. Em recuperação, o workflow tenta evitar redeploy se a identidade publicada for verificada.

### 5. Conferência pós-publicação

Confirme os jobs de publicação e registro e o link da release. A automação abre PR chore/sincronizar-vX.Y.Z → develop. Autorize a CI do bot se o GitHub indicar action_required. Revise a ancestralidade e integre por merge commit, não squash. Se houver conflito/permissão, resolva manualmente por PR com mesma ancestralidade, sem force push. Confirme o novo CD de develop e a ausência de release ativa. Não publique outra versão só para ajustar documentação.

## Falhas e incidentes

- CI falhou: corrija a causa; não contorne testes ou proteções.
- Homologação publicou mas verificação falhou: não promover. Verificar logs e SHA, recuperar o job falho se ainda elegível. Não presumir que cache é causa sem prova.
- Artefatos têm retenção de 30 dias. Se a candidata perdeu evidência depois do merge, bloquear e definir recuperação explícita; não reconstruir bytes e alegar igualdade.
- A aprovação rejeitada/cancelada não autoriza deploy. Recuperação manual na master usa as mesmas validações e Environment, sem inputs; não usar para contornar bloqueios. Preferir reexecução dos jobs que falharam na mesma execução quando aplicável.
- Se publicação real ocorreu mas registro falhou, conferir conteúdo e estado da tag/release, recuperar sem sobrescrever release publicada. O teste real de recuperação parcial de produção ainda não foi executado.
- Para incidentes com dados/migrations, preservar .cashbackup e schema 6. Preferir correção para frente compatível; não executar downgrade direto v6→v5. Ver [compatibilidade e rollback](compatibilidade-e-rollback.md).
- Hotfix a partir da última tag estável, sem misturar mudanças de develop; automatização completa do hotfix permanece evolução futura. Avaliar fluxo e conflito explicitamente antes de executar.

## Registro da v1.1.0

[Release v1.1.0](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.0) e [execução 49404377348](https://github.com/maicongaldino/csharp-cash/actions/runs/49404377348). Procedimento histórico, métricas e evidências preservados no [snapshot anterior](https://github.com/maicongaldino/csharp-cash/blob/84f9155c751aaaddaf1dc0a249db4c1a3aa48e1e/brain/infraestrutura/publicacao.md#registro-da-v110).

## Registro da v1.1.1

| Etapa | Evidência |
| --- | --- |
| CI do Gitflow e integração | [CI 49573381811](https://github.com/maicongaldino/csharp-cash/actions/runs/49573381811), PR #75, develop `854079a` |
| CD de develop | [49576858139](https://github.com/maicongaldino/csharp-cash/actions/runs/49576858139), tentativa 2; a primeira publicou, mas falhou na comparação de bytes em /dashboard; retentativa passou sem mudar código, causa não comprovada |
| Ensaio sem branch | [49578256950](https://github.com/maicongaldino/csharp-cash/actions/runs/49578256950), 9 testes, patch 1.1.1 simulado |
| Preparação efetiva | [49579377061](https://github.com/maicongaldino/csharp-cash/actions/runs/49579377061), branch `release/v1.1.1` criada e CD disparado; criação da PR bloqueada pela configuração administrativa; proprietário habilitou criação de PRs por Actions, PR #76 aberta pelo conector sem refazer build |
| Homologação da release | [49579493395](https://github.com/maicongaldino/csharp-cash/actions/runs/49579493395), SHA `8694f362740799a3d9a73f574ab5f5724cfb39bb`, candidato 16897734730, galeria 16899159512, recibo 16899334565 |
| Promoção | [CI 49580119383](https://github.com/maicongaldino/csharp-cash/actions/runs/49580119383), 307 testes, 144 combinações responsivas, 112 cenários Axe sem violações automáticas; CodeQL aprovado; PR #76 merge commit `fb35c9705165b78c7a93bfe7ca8fbf439ab32c54`, árvore idêntica `cc0f65facb054d1c16684672684db9bfdd28a9af` |
| Produção | [49581619059](https://github.com/maicongaldino/csharp-cash/actions/runs/49581619059), aprovação do Environment, deploy/HTTPS/PWA/SPA, ZIP/checksum e três PNGs reaproveitados, tag/release [v1.1.1](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.1) publicada em 2026-12-15 às 16:06 UTC; PR #77 aberta pelo bot |
| Sincronização | [CI 49584807160](https://github.com/maicongaldino/csharp-cash/actions/runs/49584807160), autorizada pelo proprietário (action_required inicial), PR #77 integrada por merge commit `84f9155c751aaaddaf1dc0a249db4c1a3aa48e1e` com árvore igual à master e ancestralidade preservada |
| Retomada da homologação contínua | [CD 49596310045](https://github.com/maicongaldino/csharp-cash/actions/runs/49596310045), reuso de candidato e recibo verificado |

Validação de manutenção sem alterações de funcionalidades ou schema. O fluxo completo de publicação e sincronização foi comprovado. A criação inicial automática de PR de release não foi reexecutada depois da correção administrativa; a criação automática de PR pós-release passou. Não declarar ensaios destrutivos/negativos de produção ou testes físicos adicionais como executados.

## Registro da v1.1.2 — 2026-12-17

| Etapa | Evidência |
| --- | --- |
| Retirada da flag no código | [PR #80](https://github.com/maicongaldino/csharp-cash/pull/80), CI [49956349740](https://github.com/maicongaldino/csharp-cash/actions/runs/49956349740), develop `996d058`, CD [49959605502](https://github.com/maicongaldino/csharp-cash/actions/runs/49959605502) |
| Preparação automática | [49960939035](https://github.com/maicongaldino/csharp-cash/actions/runs/49960939035), criação de release/v1.1.2 e [PR #81](https://github.com/maicongaldino/csharp-cash/pull/81) sem recuperação manual |
| Homologação da release | [49961020384](https://github.com/maicongaldino/csharp-cash/actions/runs/49961020384), SHA `8c6ec8f5f54ae06f1087ddacd9a32f1562d6b180`, candidato 17075010142, galeria 17074842219 e recibo 17074234106 |
| Promoção | CI [49961030757](https://github.com/maicongaldino/csharp-cash/actions/runs/49961030757) (tentativa 2 após autorização), CodeQL aprovado, [PR #81](https://github.com/maicongaldino/csharp-cash/pull/81) integrada por merge commit `95f2d30` |
| Produção | [50045693564](https://github.com/maicongaldino/csharp-cash/actions/runs/50045693564), aprovação humana, publicação e integridade verificadas, [v1.1.2](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.2) registrada em 2026-12-17 às 11:57:21 UTC, ZIP, checksum e três capturas |
| Sincronização | [PR #82](https://github.com/maicongaldino/csharp-cash/pull/82) criada automaticamente; CI [50047337193](https://github.com/maicongaldino/csharp-cash/actions/runs/50047337193) aprovado; merge commit `5af0034` |
| Retomada de develop | CD [50069687889](https://github.com/maicongaldino/csharp-cash/actions/runs/50069687889) aprovado, candidato reaproveitado, recibo 17123422882 e artefato 17123607287; nenhuma release ativa |

Árvore idêntica entre candidata, master e develop no fechamento: `e34f0317159ed6aa7c42db7f7383da8f08c1c3ca`. O workflow de produção não referencia mais CASH_FLUXO_RELEASE_V2 em ambas as branches. Após a conclusão do ciclo, o proprietário confirmou a exclusão da variável no GitHub em 2026-12-17 (relato do proprietário; o conector não permite consultar variáveis administrativas). Permanecem CASH_DEPLOY_HOMOLOGACAO e CASH_DEPLOY_PRODUCAO. Não reexecutar workflows históricos dependentes da flag ou dos secrets removidos.

Criação inicial automática da PR e Environment de homologação em release/v* comprovados. A CI de promoção exigiu autorização para executar a PR do bot; não houve falha de teste na primeira tentativa, que ficou action_required. O CD de produção reaproveitou o candidato homologado, sem nova compilação ou galeria. Revogação dos tokens legados na Cloudflare, ensaios negativos/retomada parcial, automação de hotfix e verificações físicas continuam pendentes; não impedem novas features. Nenhuma nova versão ou deploy de produção é necessário para registrar este fechamento documental.

## Registro da v2.0.0 — 2026-12-22

| Etapa | Evidência |
| --- | --- |
| Infraestrutura isolada de produção (`$0/mês`) | Supabase `csharp-cash-producao` (`fvtdetqgzutdfkkdjtic`, `us-east-1`, 8 migrations, RLS + hardening, Resend Custom SMTP `csharpcash.com.br`, senha 15 chars, OTP 8 dígitos, templates C#ASH); Northflank `cash-api-producao` stateless (`master`, X.509 exclusivo, `GET /health` → `200`); Cloudflare Worker `csharp-cash` com `CASH_PROXY_SEGREDO` exclusivo e Custom Domain `https://csharpcash.com.br` |
| Configuração Wrangler produção | [PR #104](https://github.com/maicongaldino/csharp-cash/pull/104) (`develop @ 0364e77`, CI `#51216296674`, CD `#51217095604`) |
| Preparação automática | [51217720869](https://github.com/maicongaldino/csharp-cash/actions/runs/51217720869), criação de `release/v2.0.0` e [PR #105](https://github.com/maicongaldino/csharp-cash/pull/105) |
| Homologação da release | [51217847876](https://github.com/maicongaldino/csharp-cash/actions/runs/51217847876), candidato, galeria, verificação HTTPS e recibo arquivados |
| Promoção | CI [51217861121](https://github.com/maicongaldino/csharp-cash/actions/runs/51217861121), CodeQL [51217857351](https://github.com/maicongaldino/csharp-cash/actions/runs/51217857351), [PR #105](https://github.com/maicongaldino/csharp-cash/pull/105) integrada por merge commit `c174332` |
| Produção | [51219283377](https://github.com/maicongaldino/csharp-cash/actions/runs/51219283377), aprovação humana no Environment `producao`, publicação verificada em `https://csharpcash.com.br` e [v2.0.0](https://github.com/maicongaldino/csharp-cash/releases/tag/v2.0.0) registrada |
| Sincronização | [PR #114](https://github.com/maicongaldino/csharp-cash/pull/114), CI [51220222468](https://github.com/maicongaldino/csharp-cash/actions/runs/51220222468), integrada por merge commit `b857502` em `develop` |
