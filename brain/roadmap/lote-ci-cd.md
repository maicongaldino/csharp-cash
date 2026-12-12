# Lote — CI/CD profissional e versionamento

Aprovado pelo proprietário em 2026-12-06. Base: develop f957adc. Cloudflare Workers Static Assets permanece como destino; preservar endereço e banco local. Produção oficial, renomeação de branch e alterações administrativas não executadas automaticamente.

## Plano
- [ ] [CASH-0050 — Arquitetura profissional de CI/CD](../tarefas/CASH-0050.md): Registrar arquitetura aprovada, escopo, gates e plano de migração sem ativar produção.
- [ ] [CASH-0051 — Otimização de jobs e artefatos](../tarefas/CASH-0051.md): Preservar check agregado, validar build de raiz, capturas condicionais no job de build, cancelar PRs obsoletas, validar apenas a raiz Cloudflare. Medir CI real antes de alegar ganho.
- [ ] [CASH-0052 — Migrar para Wrangler estável](../tarefas/CASH-0052.md): Gerar lockfile confiável no registry, auditar e comparar dry run/configuração e publicação com CLI atual; preservar Worker e origem.
- [ ] [CASH-0053 — Homologação automática pela develop](../tarefas/CASH-0053.md): Deploy somente de develop após todos os checks, artefato íntegro e SHA atual. Gate administrativo CASH_DEPLOY_HOMOLOGACAO preservado; validar publicação HTTPS.
- [ ] [CASH-0054 — Cache, PWA e verificação pós-deploy](../tarefas/CASH-0054.md): Validar headers, recursos WASM, Service Worker e atualização voluntária no mesmo endereço, inclusive cliente com versão anterior.
- [ ] [CASH-0055 — SemVer e metadados de build](../tarefas/CASH-0055.md): Calcular incremento Gitmoji com revisão de ambiguidades; manter manifesto/lockfile sincronizados e exibir metadados offline sem recompilar para promover candidato.
- [ ] [CASH-0056 — Preparação automatizada de releases](../tarefas/CASH-0056.md): Preparar PR de release, incremento escolhido, changelog e candidato identificável; primeiro release com baseline explícito. Não publicar.
- [ ] [CASH-0057 — GitHub Releases e publicação controlada](../tarefas/CASH-0057.md): Validar permissões e migração master/main; promover artefato exato homologado, tag/release idempotente, ambiente e credenciais isolados. Sem produção até autorização.
- [ ] [CASH-0058 — Rastreabilidade e rollback](../tarefas/CASH-0058.md): Resumos, SHA, digest, logs e histórico de deploy. Rollback compatível com SQLite e PWA; sem perda de dados.
- [ ] [CASH-0059 — Auditoria consolidada CI/CD](../tarefas/CASH-0059.md): Executar matriz completa, simular falhas, validar segurança, regressões, permissões e documentação; revisão independente e aceite de homologação.

## Estratégia de execução
Um lote numerado, PR para develop, CI completo e squash após revisão. Primeira implementação mantém CLI cf fixado e gate explícito de homologação, elimina dependência da branch antiga, arquiva raiz com manifesto independente do deploy, conserva testes essenciais e check agregado. Capturas usam o candidato baixado; Pages completo opcional e obrigatório em PR de produção. Scripts de portabilidade continuam no repo. Reexecutar e verificar cada etapa antes de promover.
Bloqueio: checkout local e registry npm indisponíveis por DNS. Não inventar lockfile Wrangler. Usar próximo ciclo CI para validar mudanças e executar migração em ambiente com registry.

## Incremento 2
CI do primeiro incremento aprovada (47711842755). Gerador de identidade offline e interface implementados; 4 testes isolados aprovados. Ensaio Wrangler temporário sem credenciais para obter lockfile autêntico e auditar, preservando cf até revisão. Preparação de release/changelog, cache e rollback seguem pendentes.

CI 47718872223 falhou por formatação de import e consequência na identidade do build. Corrigido encadeamento de geração, compilação e smoke; nenhuma redução de checks. Wrangler não chegou a executar.

## Incremento 3
CI 47723292998 aprovada, incluindo Wrangler e identidade offline; lockfile autenticado pelo SHA-256. Recuperação do arquivo no runner para transferência textual exata, sem regenerar ou publicar. Implementados gerador de cache e preparação de release em patch read-only, com testes na CI. Ainda faltam versionar lockfile e substituir cf, verificar HTTP/cache, automatizar PR, promoção e rollback. Não iniciar produção.

## Incremento 4
CI 47725494398 aprovada. Lockfile Wrangler recuperado integralmente (blob Git idêntico ao original), versão fixada e CLI antigo/ensaio temporário removidos. Verificação HTTP de cache e conteúdo ampliada. Preparação de release permanece em patch revisável. CI do novo incremento, deploy de homologação, automatização da PR de release e auditoria ainda pendentes.

## Incremento 5
CI 47727276379 aprovada com Wrangler e cache. Preparação opcional de PR com token temporário, recibo de homologação e gate read-only de promoção implementados. Nenhuma alteração administrativa nem deploy/tag/release de produção. CI do incremento, verificação de primeiro deploy real, automação final de release e auditoria pendentes.

## Incremento 6
CI 47729250826 aprovada. Fluxo opcional de produção protegido por habilitação e confirmação explícita, promoção de artefato exato, registro idempotente de release e pacote; triagem de rollback manual. Novos testes e dry run de produção na CI; auditoria consolidada, execução real de homologação e permissões administrativas ainda pendentes. Produção permanece desabilitada.

## Revisão do escopo de hospedagem
Proprietário aprovou a retirada de Pages na PR #27. Cloudflare é o único destino; preservar testes de PWA, SPA, segurança e SemVer no candidato de raiz. As decisões anteriores sobre portabilidade são históricas e não compõem o aceite atual.

## Evolução: CI e CD independentes
Após aprovação do proprietário, evitar testes duplicados no pós-merge. CI gera candidato; CD prova PR/árvore/digest/checks, promove bytes inalterados e chama CI completa somente se a prova não estiver disponível. Manter recibos compatíveis e medir tempo real.

## Encerramento operacional
PR #29 integrada em d7660da. CI 47750834268 aprovada: 185 testes, 54 cenários offline e 60 com dados fictícios, 36 hashes PWA, zero achados npm. Job CI 117 s contra 163 s (−28,2%); CD 47751396460 aprovada, seleção 15 s, publicação/verificação 24 s contra 33 s; fallback ignorado como esperado. Recibo 16030745000, candidato 16030391159, build 64a73ecbb92bcfa90416fad8a1862e03b8ae23e3. Evidência: https://github.com/maicongaldino/csharp-cash/pull/29#issuecomment-7472085646. Não marcar aceite formal integral enquanto proteção de branches, revisão independente, fallback real e release oficial pendentes. Produção intacta.
