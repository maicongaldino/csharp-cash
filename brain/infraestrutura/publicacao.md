# Publicação — guia operacional vigente

Atualizado em 2026-12-14, após a v1.1.0. Este documento explica **o fluxo que existe hoje**. A simplificação estudada está em [CASH-0093](../tarefas/CASH-0093.md); não usar o fluxo proposto como instrução vigente até implementação, configuração e aceite.

## Ambientes e responsabilidades

| Ambiente | Origem | Gatilho | Acesso |
| --- | --- | --- | --- |
| Local | localhost:4300 | npm start | Desenvolvimento e testes com dados fictícios |
| Homologação | develop | Merge de PR aprovada; CD automático | https://csharp-cash-homologacao.baseweb.workers.dev/ |
| Produção | master (branch padrão) | Workflow manual autorizado | https://csharp-cash.baseweb.workers.dev/ |

A aplicação é estática, PWA local-first; cada origem possui seu próprio banco SQLite/OPFS. Um deploy não transfere dados entre ambientes. Não use dados financeiros reais em homologação, capturas, artefatos ou logs.

- CI: [CI — Qualidade e Build](https://github.com/maicongaldino/csharp-cash/actions/workflows/ci.yml). Testes, auditoria, build, PWA, smoke, Axe e candidato verificável; sem credenciais de publicação.
- CD: [CD — Homologação Cloudflare](https://github.com/maicongaldino/csharp-cash/actions/workflows/cd-homologacao.yml). Reutiliza os bytes aprovados da PR quando sua procedência e árvore são comprovadas; fallback de CI completa quando não há prova suficiente.
- [Preparar release](https://github.com/maicongaldino/csharp-cash/actions/workflows/preparar-release.yml): propõe SemVer, changelog e PR para develop.
- [Validar e publicar release](https://github.com/maicongaldino/csharp-cash/actions/workflows/validar-release.yml): promove o candidato homologado sem recompilar, verifica produção e registra a versão pública.

## 1. Publicar em homologação

1. Crie branch de trabalho a partir de develop; abra PR para develop. Revise o diff e aguarde os checks obrigatórios, inclusive Validação da aplicação.
2. Faça squash merge da PR (exceto reconciliação de ancestralidade, que exige merge commit).
3. O push em develop inicia CD — Homologação Cloudflare automaticamente. A variável CASH_DEPLOY_HOMOLOGACAO deve estar em true.
4. Confirme sucesso de Publicação de homologação na Cloudflare, não apenas a conclusão da CI. O job verifica a ponta, o pacote, HTTPS, SPA, cache e arquivos servidos e gera o recibo.
5. Confira o site, a funcionalidade alterada e o candidato da execução. Para mudanças de schema, faça o ensaio operacional aplicável com cópia externa e perfil descartável; consulte [compatibilidade e rollback](compatibilidade-e-rollback.md).
6. Registre link do CD, SHA integrado, árvore, versão e evidências na tarefa. A mesma versão no package.json pode identificar builds de desenvolvimento diferentes: compare também a identidade do build e o recibo.

Não é necessário disparar workflow manual para cada PR. Para retomar homologação, em Actions > CD — Homologação Cloudflare > Run workflow, selecione develop; forcar_ci=false reaproveita candidato elegível e true exige CI integral. Não use a opção de forçar CI como rotina.

### Configuração administrativa vigente

| Tipo | Nome | Finalidade |
| --- | --- | --- |
| Variable | CASH_DEPLOY_HOMOLOGACAO | Habilitar deploy automático de homologação |
| Variable | CASH_DEPLOY_PRODUCAO | Interruptor administrativo de produção |
| Variable opcional | CASH_HOMOLOGACAO_SUBDOMINIO | Subdomínio workers.dev de homologação; padrão baseweb |
| Variable opcional | CASH_PRODUCAO_SUBDOMINIO | Subdomínio workers.dev de produção; padrão baseweb |
| Secret | CLOUDFLARE_ACCOUNT_ID | Conta Cloudflare |
| Secret | CLOUDFLARE_API_TOKEN_HOMOLOGACAO | Credencial exclusiva do Worker de homologação |
| Secret | CLOUDFLARE_API_TOKEN_PRODUCAO | Credencial exclusiva do Worker de produção |

Os dois Workers já existem. Restringir credenciais aos respectivos destinos conforme permissões disponíveis e usar apenas no passo de deploy. Não registrar valores. Manter branch padrão master, regras de proteção, checks e CI de forks sem secrets. A configuração de Environments protegidos proposta na CASH-0093 ainda não é pressuposto deste manual.

## 2. Preparar a próxima versão

A produção requer autorização específica. Uma nova release começa com a escolha/revisão de SemVer: patch para correções compatíveis, minor para funcionalidades compatíveis, major para incompatibilidade no contrato público. Mudanças de schema exigem análise independente de compatibilidade e recuperação; uma migration não determina automaticamente o incremento.

O preparador atual exige master ancestral de develop. Após uma promoção por merge commit, a master pode ter um commit de integração exclusivo mesmo com a mesma árvore. Confira antes de preparar. Quando necessário, reconcilie por branch intermediária a partir de develop, integrando master, revise o conteúdo e abra PR para develop com merge commit e checks obrigatórios. Não atualize master para resolver essa divergência, não use force push ou squash na reconciliação e não descarte alterações exclusivas. A PR #69 registrou esse procedimento. Não confundir divergência de histórico sem arquivos com ausência de mudanças reais.

Abra Actions > Preparar release > Run workflow:
- Branch: develop.
- incremento: auto, patch, minor ou major; revisar a sugestão. O modo auto rejeita títulos ambíguos e ausência de incremento.
- criar_pr: true para tentar abrir a PR de preparação; false para obter o patch revisável. O GitHub pode exigir habilitação de criação de PR por Actions e aprovação da execução originada pelo GITHUB_TOKEN. Alternativa: aplicar o patch em branch temporária ou executar o preparador localmente.

Revise package.json, as duas entradas de versão no package-lock.json, CHANGELOG.md e os dados de compatibilidade. A versão não deve alterar dependências. Integre a PR de preparação para develop após CI; aguarde novo CD com essa versão. Não promover o CD anterior ao versionamento.

### 3. Promover para master

1. Confirme que o candidato de release está homologado e com evidências operacionais aplicáveis. Anote o ID numérico do CD que publicou de fato, não o CI, o SHA nem um ensaio anterior.
2. Abra PR develop → master com identificação da versão, links de CI/CD, árvore homologada e limitações.
3. Aguarde checks e CodeQL. Use merge commit para preservar o histórico; não squash. Confira que a árvore da master integrada é idêntica à do recibo homologado. A master só passa a representar a nova versão no Git; o site continua na versão anterior até o deploy.
4. Confira CodeQL na ponta de master, autorização e configuração administrativa antes da publicação.

### 4. Validar e publicar

Abra Actions > [Validar e publicar release](https://github.com/maicongaldino/csharp-cash/actions/workflows/validar-release.yml) > Run workflow. A branch deve ser master.

| Campo | Ensaio opcional sem deploy | Publicação efetiva |
| --- | --- | --- |
| execucao_homologacao | ID do CD homologado | Mesmo ID |
| publicar_producao | false | true |
| confirmar_versao | Pode informar a versão | Versão exata do package.json, sem v |
| ensaiar_capturas | true se desejar validar galeria | false |

O ensaio sem deploy **é opcional no workflow atual**; não é uma dependência técnica da execução de produção. Foi utilizado como precaução na v1.0.0/v1.1.0. Ele valida identidade, conteúdo e árvore, e opcionalmente gera imagens sem arquivá-las. O ensaio não cria tag/release e não libera produção.

Uma execução efetiva já valida o candidato, exige a autorização administrativa e a confirmação de versão, gera e valida os três PNGs fictícios, instala Wrangler, confere integridade/ponta, publica exclusivamente os arquivos homologados, verifica HTTPS e prepara o pacote. O job Registrar GitHub Release usa permissão de escrita isolada e publica tag, changelog, ZIP, checksum e galeria depois da verificação. Não é necessário rodar o ensaio de capturas a cada release para cumprir os gates do workflow; manter o ensaio específico para alterações no runner ou investigação, quando justificado. A futura simplificação remove o disparo duplicado habitual, não as verificações.

### 5. Conferência pós-publicação

- Verifique os dois jobs bem-sucedidos no workflow de publicação; o primeiro sozinho não garante GitHub Release.
- Confira o endereço de produção, metadados de build, service worker e recursos. PWA já aberta pode aguardar o ciclo de atualização; não force limpeza de cache ou do armazenamento financeiro.
- Confira tag no commit de master, release pública estável, ZIP, SHA256SUMS.txt e os três PNGs; links do README devem apontar para a versão estável.
- Registre a versão, commit, árvore, CD homologado, execução de produção e evidência de migração no Brain. Não altere anexos de release pública para encobrir problemas.

## Falhas e incidentes

| Situação | Ação |
| --- | --- |
| CI falhou | Corrigir na branch de trabalho; não integrar nem contornar checks |
| CD falhou ou publicação foi ignorada | Conferir gate, ponta, variável, artefato e logs; não promover execução sem recibo de deploy verificado |
| Artefato expirou ou árvore/versão não coincide | Bloquear; gerar e homologar novamente o candidato elegível, com nova evidência. Nunca escolher por versão ou latest apenas |
| Captura falhou antes do deploy | Corrigir runner/fixture e revalidar; não publicar imagens ou dados reais |
| Deploy aconteceu, mas registro da release falhou | Conferir o conteúdo já servido, SHA e recibo; retomar o mesmo candidato pelo procedimento suportado, sem sobrescrever release pública. O fluxo atual pode repetir deploy em recuperação parcial; não assumir exactly-once |
| Defeito após migração de schema | Preservar dados e backups, interromper novas promoções e preparar correção para frente compatível com o schema vigente |

Na v1.1.0, v5 → v6 foi ensaiada com os binários reais e reportada aprovada pelo proprietário. A v1.0.0 não abre schema 6. Rollback de arquivos na Cloudflare não reverte o SQLite local e pode deixar o aplicativo incompatível. Nunca faça downgrade automático ou limpe dados. Consulte o protocolo de recuperação.

## Registro da v1.1.0

Publicada em 2026-12-14 às 19:08 (Brasília). [Release pública](https://github.com/maicongaldino/csharp-cash/releases/tag/v1.1.0).

| Evidência | Referência |
| --- | --- |
| CI da preparação | [49398490171](https://github.com/maicongaldino/csharp-cash/actions/runs/49398490171) |
| CD definitivo | [49400540924](https://github.com/maicongaldino/csharp-cash/actions/runs/49400540924) |
| PR de promoção | [#71](https://github.com/maicongaldino/csharp-cash/pull/71) |
| CI da promoção | [49401416160](https://github.com/maicongaldino/csharp-cash/actions/runs/49401416160) |
| Ensaio opcional | [49403369338](https://github.com/maicongaldino/csharp-cash/actions/runs/49403369338) |
| CodeQL master | [49403175828](https://github.com/maicongaldino/csharp-cash/actions/runs/49403175828) |
| Publicação e registro | [49404377348](https://github.com/maicongaldino/csharp-cash/actions/runs/49404377348) |
| Commit develop | b03c590e4663d106d4e851eda3c5b46ebea06a1b |
| Commit master/tag | 30f7462bab19043d72f066b6670e29f06bf8ed8b |
| Árvore Git | 97bd1cd10b0db85d904ba27a291edfc4a30b29e4 |
| SHA-256 manifesto (notas da release) | ad6c24780d9049a269e5a6f5e364911f8db3266af9054439645f13b88496d35d |

O registro público confirma os cinco anexos e a tag. CI de preparação: 144 combinações, 112 cenários Axe sem violações automáticas, 100 revisões manuais; CI da promoção: 101 revisões manuais. As verificações físicas e manuais adiadas continuam nas pendências. Não confundir validação automatizada com acessibilidade universal.
