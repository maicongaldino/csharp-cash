# Compatibilidade e ensaio de rollback — v1.0.0

## Estado da validação

Este documento é um protocolo de aceite, não uma declaração de compatibilidade. Chrome foi o motor do CI anterior à branch de qualidade. Firefox desktop, Safari macOS e Safari iOS precisam de evidência real do candidato final. Edge usa Chromium, mas não herda automaticamente o aceite de permissões/instalação. Registrar versão exata do navegador, SO, SHA do build, data, modo (aba/PWA), resultado e limitações. Não usar perfil com dados reais. A homologação usa dados isolados por origem.

A persistência exige contexto seguro, Web Worker, Web Locks, OPFS e SyncAccessHandle Pool do SQLite WASM. Não oferecer armazenamento financeiro alternativo inseguro nem limpar OPFS para contornar incompatibilidade. A seleção de pasta depende da File System Access API e de autorização; quando indisponível, a exportação e a restauração manual cifrada continuam disponíveis. A instalação depende do navegador; ausência de botão não significa ausência de funcionamento offline. Referências: [SQLite WASM e VFS](https://sqlite.org/wasm/doc/tip/persistence.md), [seleção de pasta](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker), [WebDriver Safari](https://developer.apple.com/documentation/webkit/testing-with-webdriver-in-safari).

## Smoke com navegador real (sem novas dependências npm)

Executar com Node e npm definidos pelo projeto, checkout limpo e dependências instaladas. Usar build de produção já validado por `validar-pwa-candidato.mjs`; não serve o dev server. Iniciar driver oficial **local**, vinculado ao loopback, em outra janela do terminal. Não expor o driver à rede.

- Firefox: instalar geckodriver compatível com o Firefox e executar `geckodriver --host 127.0.0.1 --port 4444`.
- Safari macOS: habilitar automação remota conforme a documentação Apple, executar `safaridriver --enable` se necessário e `safaridriver -p 4445`.
- Chrome: instalar chromedriver compatível e executar `chromedriver --port=9515` (o runner CDP atual continua obrigatório).

```sh
node tools/testes/executar-compatibilidade.mjs firefox 4444 frontend/dist/csharp-cash
node tools/testes/executar-compatibilidade.mjs safari 4445 frontend/dist/csharp-cash
```

O runner cria sessão WebDriver, origem local aleatória, serve apenas recursos PWA validados com headers de produção, grava meta fictícia, recarrega, verifica cache/prefetch, bloqueio de segunda aba, simula indisponibilidade de rede, restaura backup fictício AES-GCM preparado por Node e rejeita senha errada, confirma transações restauradas, prepara novo arquivo e verifica a alternativa manual quando não existe seletor de pasta. Encerra a sessão e limpa somente os arquivos temporários próprios. Não toca no Cloudflare, não limpa OPFS existente e não afirma que um download foi salvo só por existir um link.

## Ensaio de rollback local (dois candidatos)

Usar dois diretórios de build imutáveis, com metadados de SHA completo **distintos** e verificáveis. Para um build local identificável, em cada checkout limpo separado, executar `node frontend/tools/publicacao/metadados-build.mjs --ensaio-local` na raiz do checkout. Em revisões anteriores à separação, use o gerador da própria revisão, `node tools/publicacao/metadados-build.mjs --ensaio-local`, se disponível, ou o artefato histórico já validado. O gerador consulta HEAD real e grava SHA e data, sem inventar execução ou tentativa de Actions; recusa árvore suja ou execução na CI. Em seguida executar o build de produção e gerar headers conforme a CI. O candidato de ensaio é exclusivamente local, não pode servir como recibo de homologação. Não commitar o arquivo de metadados gerado nem editar metadados após build. Se usar artefato real, verificar manifesto, integridade e identidade de origem; SHA sintético não ancestral ou histórico incompleto deve bloquear a triagem. Não substituir por outro SHA apenas para passar.

```sh
node tools/publicacao/validar-rollback.mjs SHA_ATUAL SHA_ANTERIOR
node tools/testes/executar-compatibilidade.mjs chrome 9515 CAMINHO_ATUAL CAMINHO_ANTERIOR
```

A triagem Git é conservadora: exige ancestralidade, mesma entrada SQLite do lockfile e ausência de commits intermediários críticos (inclusive alterações revertidas). Se bloquear, não contornar o script: revisar schema, seleção do banco recuperado, formato do backup e invariantes, testar cópia isolada com procedimento específico. Uma aprovação não é autorização operacional.

O ensaio inicia na versão anterior, grava 37%, atualiza para a atual, confere SHA renderizado e meta, grava 42%, retorna à anterior na mesma origem e verifica SHA, valor, cache e reabertura offline; volta à atual para verificar novamente os dados e executar o fluxo de backup. Não limpar cache, desregistrar service worker ou mudar origem para simular sucesso. Se o SW não anunciar/ativar a versão anterior conhecida, registrar falha real e investigar estratégia de correção de versão; a aprovação do teste não substitui verificação dos artefatos ou rollback de infraestrutura. **Nenhuma reversão de homologação ou produção é executada por este script.**

## Matriz manual restante

| Jornada | Chrome/Edge | Firefox desktop | Safari macOS | Safari iOS/PWA |
| --- | --- | --- | --- | --- |
| Abertura, gravação, reload, concorrência | Confirmar no candidato | Executar runner | Executar runner | Teste físico |
| Cache, offline, atualização e rollback | Runner + ensaio | Runner + ensaio | Runner + ensaio | Teste físico |
| Instalação, ícones, abertura standalone | Teste real | Verificar suporte | Teste real quando disponível | Adicionar à Tela de Início e testar |
| Backup manual, arquivo realmente salvo e restauração em outro perfil | Teste real | Teste real | Teste real | App Arquivos/compartilhamento |
| Pasta automática, revogação, cinco cópias | Teste real se suportado | Alternativa manual se indisponível | Alternativa manual se indisponível | Alternativa manual se indisponível |
| Persistência, quota, falhas e recuperação | Teste isolado | Teste isolado | Teste isolado | Teste físico |
| Teclado, zoom 200%, reflow, leitor de tela, contraste | Auditoria | Auditoria | VoiceOver | VoiceOver e toque |

Em cada navegador, confirmar os seis destinos, tema claro/escuro, rascunho ao navegar, cancelar descarte, gravação confirmada, restauração do mesmo arquivo cifrado em perfil novo, arquivo baixado fora da origem, senha errada sem perda da base, permissão recusada sem travar uso, fechamento forçado como limitação de rascunho em memória. Não simular aprovação de prompts nativos, downloads ou instalação. Separar resultados automatizados de testes humanos. Registrar no CASH-0076 e CASH-0077.

## Gate de release

Depois de concluir axe-core, revisão independente, correções e validação local consolidada, integrar o lote em develop pelo fluxo aprovado. Conferir CI/CD e recibo de homologação com SHA e digest corretos. Em árvore limpa, usar o preparador existente com incremento major para propor v1.0.0 (base estável confirmada, ainda 0.0.1; verificar ancestralidade e versão antes). Revisar versão no package.json/lockfile, CHANGELOG, README e identidade exibida offline. Preparar candidato e evidências para PR de release, sem ativar variável de produção, criar secrets, publicar, criar tag ou executar rollback remoto. Validar os checks da release e solicitar autorização explícita de produção. CASH-0030 continua planejada.


## Retorno por nova compilação do mesmo SHA

O ensaio de 7c84418 → 79cfc88 comprovou a reversão e a reabertura offline; o retorno ao manifesto de 7c84418 já conhecido não foi anunciado. Não declarar ciclo completo. Manter modo original de dois builds como diagnóstico. A alternativa proposta é avançar para uma terceira compilação imutável do **mesmo SHA atual**, com identidade e manifesto novos, gerados pelo processo normal de build. Não editar o manifesto ou o JSON após compilar, não limpar cache, não desregistrar SW e não trocar origem.

```sh
node tools/testes/executar-compatibilidade.mjs chrome 9515 CAMINHO_ATUAL CAMINHO_ANTERIOR CAMINHO_RETORNO
```

O terceiro candidato deve ter SHA idêntico ao atual, data de compilação posterior, manifesto distinto dos dois anteriores e JavaScript compilado com hash novo. Produzir em checkout limpo separado com `--ensaio-local` e build normal; preservar os três diretórios e seus hashes. O runner valida todos os artefatos, mantém triagem Git da reversão, exige anúncio de versão, confere SHA exibido e identidade servida, dados escritos após a primeira atualização e reabertura offline da versão revertida e da recompilação de retorno. A restauração cifrada também é testada no candidato final. Se algum estágio falhar, conservar o erro; não considerar aprovado por apenas alcançar um manifesto novo. A validação da recompilação não substitui o procedimento de publicação de infraestrutura: antes de produção, documentar como gerar candidato de correção com a mesma fonte, validar CI/recibo e obter autorização explícita de deploy. Nenhum candidato remoto é publicado por esse script.


## Execução opt-in em runner da CI

Para a PR de qualidade, etiqueta ensaio-rollback aciona tools/testes/ensaiar-rollback-ci.sh no job existente, com checkout de histórico completo somente quando solicitado. Triagem pelo SHA ancestral real da base da PR e SHA de merge da CI. Artefatos promovidos podem conter o SHA sintético de outra PR; não sobrescrever metadados, fabricar ancestralidade ou contornar a triagem. Compilar a base real em worktree descartável, com identidade de ensaio sem IDs de CI, e gerar recompilação de retorno do mesmo HEAD em pasta externa ao dist principal. O terceiro build tem data posterior e manifesto diferente. São dois builds adicionais estritamente diagnósticos, nunca candidatos de promoção. Usar ChromeDriver do runner em loopback; provar meta e movimentações fictícias antes/depois, identidade exata renderizada e servida, reabertura offline e backup. Integridade do build principal permanece obrigatória. Logs, manifestos e metadados ficam no artefato cash-rollback por SHA. O ensaio não modifica homologação/produção e não substitui teste físico Safari nem rollback do artefato real publicado. Retirar etiqueta após evidência; falhas não são ignoradas.


### Resultado do CI #245

O ciclo de três candidatos passou em Chrome 158.0.8127.88 no runner Linux, com ancestral real 79cfc88, SHA de build 642994af9f4a60bcb323f0774de04836cbc855cd e recompilação do mesmo SHA. Logs e identidades estão no [artefato de rollback](https://github.com/maicongaldino/csharp-cash/actions/runs/47977299882/artifacts/16130392877), detalhados em [CASH-0077](../tarefas/CASH-0077.md). Não repetir automaticamente o ensaio: retirar etiqueta ensaio-rollback após coleta. A produção e o candidato de promoção permaneceram intactos. Safari, leitor de tela, instalação/download e rollback de base recuperada continuam sem evidência.


## Triagem de artefatos homologados — Build once, deploy many

PR #48 integrada em `c861045`, [CI #277](https://github.com/maicongaldino/csharp-cash/actions/runs/48692451032) e [CD](https://github.com/maicongaldino/csharp-cash/actions/runs/48693021496) aprovados. Recibo 16477912701 e candidato 16477772856 conferidos: 43 SHA-256 e 37 SHA-1, digest do manifesto correspondente. `ee1dbc9` é pai direto de `c861045`; SQLite idêntico; os builds sintéticos `7c4ff2e` e `504cb4c` divergem, mas árvores coincidem com os commits integrados. O validador original permanece inalterado e deve rejeitar SHAs divergentes.

Novo diagnóstico somente leitura `tools/publicacao/triar-rollback-homologado.mjs` obtém recibos e candidatos diretamente de execuções CD aprovadas via GitHub CLI, confere manifesto SHA-256, PWA, recibo, jobs, árvore de build, identidade e origem da PR; exige histórico Git completo sem refs de substituição e chama a triagem existente com os commits integrados comprovados. Não edita metadados, não executa o runner de navegador nem autoriza publicação. O download usa GitHub CLI diretamente pelo ID de cada artefato, compara SHA-256 do ZIP recebido com o digest da API antes de extrair e aceita apenas os caminhos e tipos esperados, com limites de quantidade e tamanho. Depois verifica os arquivos contra o recibo confiável. O teste local do comando completo exige `gh` autenticado e conectividade. CI e testes de regressão do incremento pendentes.

Em checkout completo atualizado, com Node, Python 3 (3.9 ou superior) e GitHub CLI autenticado, executar na raiz:

```sh
node tools/publicacao/triar-rollback-homologado.mjs maicongaldino/csharp-cash 48693021496 48691864271
```

IDs são os dois CDs aprovados examinados; reavaliar para o candidato final. Se houver falha, não contornar; obter evidência ou tratar incompatibilidade. A triagem positiva ainda exige ensaio com base fictícia recuperada, cache/SW, identidade real, retorno offline e autorização operacional específica. Nenhum rollback remoto ou produção.

CI #278 aprovado: regressão de vínculo Git passou, duas auditorias npm sem vulnerabilidades reportadas, Axe 64 cenários/zero violações/51 revisões manuais. Code review do incremento acrescentou conferência do digest dos ZIPs, download pelo ID, extração restrita e testes de digest adulterado/caminhos inválidos. Novo CI obrigatório; comando real e ensaio no navegador continuam pendentes. Sem produção.


## Ensaio local dos artefatos exatos homologados — CASH-0077

PR #49 integrada em `a1fcfea157b01d6d1e43795f86262fe7bd9fc03e`; CI #279 (242/242 testes) e CD 48696191085 aprovados. O proprietário executou a triagem real dos CDs 48693021496 e 48691864271 no Windows, com saída aprovada, sem comprovar navegação. Candidato da PR #49 e recibo conferidos (43 SHA-256 e 37 SHA-1); nenhuma alteração funcional desde PR #48. O runner original exigia ancestralidade entre SHAs sintéticos, bloqueando os artefatos exatos mesmo com recibos válidos.

Novo modo explícito `--homologado` reaproveita o download, verificação do ZIP/manifesto/PWA e triagem Git por recibos de `comHomologacoes`. Carrega os recursos verificados em memória e remove apenas os diretórios temporários próprios; conserva as identidades originais. Exige terceiro build LOCAL posterior da fonte integrada comprovada do CD atual, com SHA integrado e IDs de CI nulos, manifesto/JS novos. Não aceita substituição de metadados do pacote. Modo antigo permanece com a triagem Git original. No modo homologado, restaura a fixture cifrada antes das trocas, verifica as cinco movimentações da base, grava duas novas, confirma valores e meta após atualização, reversão e retorno offline na mesma origem isolada; verifica exclusividade no ancestral e no retorno, prepara exportação. Não comprova download real, integridade do arquivo exportado fora do browser, Safari físico ou rollback remoto.

Preparar o retorno em worktree descartável limpo no commit integrado do CD atual (para este par: a1fcfea157b01d6d1e43795f86262fe7bd9fc03e), com npm e Node definidos no projeto. Na raiz desse worktree: npm ci --strict-peer-deps --strict-allow-scripts --no-audit; node tools/publicacao/metadados-build.mjs --ensaio-local; npm run build -- --configuration production. Não alterar os metadados após compilar. Na raiz do checkout com o novo runner, iniciar chromedriver compatível, restrito ao loopback (porta 9515), e executar:

```sh
node tools/testes/executar-compatibilidade.mjs chrome 9515 --homologado maicongaldino/csharp-cash 48696191085 48693021496 CAMINHO_ABSOLUTO_DO_WORKTREE/dist/csharp-cash
````

Usar dados fictícios, nunca apontar para a origem publicada. A recompilação de retorno é diagnóstica e não pode ser promovida; o operador deve produzi-la no checkout indicado, não fornecer build arbitrário com metadados editados. Se falhar, manter gate pendente. Regressões da validação de retorno adicionadas, CI e ensaio real do novo modo ainda pendentes. Não alterar workflows nem publicar produção.


## Ensaio operacional homologado — execução reportada pelo proprietário

[PR #50](https://github.com/maicongaldino/csharp-cash/pull/50) integrada em develop `3d38276d1782c186dd1ab1da38577b169c1e8027`. [CI #280](https://github.com/maicongaldino/csharp-cash/actions/runs/48715792040): 243 testes aprovados, zero falhas, zero vulnerabilidades npm reportadas em ambas as auditorias, Axe 64 cenários sem violações automáticas e 51 entradas de contraste a revisar. [CD 48716350901](https://github.com/maicongaldino/csharp-cash/actions/runs/48716350901) aprovado com candidato reutilizado, publicação e integridade HTTPS verificadas.

O proprietário executou o executor local v2 no Windows com Node v26.13.1, npm 11.20.0, ChromeDriver 158.0.8127.107 e GitHub CLI autenticado. As sete etapas (worktree, dependências, identidade local, build, cache, PWA e ensaio) reportaram OK, sem deploy. O código do executor foi conferido: fixa o SHA integrado acima, CDs 48716350901/48696191085 e exige os marcadores REVERSAO_ANTERIOR_OK, ROLLBACK_LOCAL_OK e COMPATIBILIDADE_OK antes de registrar status final aprovado. A saída informada não contém falha. Evidência positiva reportada para atualização, reversão e retorno local com fixture recuperada, reabertura offline e identidade. O JSON final e o log detalhado permanecem com o proprietário; não atribuir inspeção independente desses arquivos. Node local diferente da CI v24.22.2; ensaio operacional, não reprodução exata do ambiente CI. [Registro da execução](https://github.com/maicongaldino/csharp-cash/pull/50#issuecomment-7622904315).

Não repetir o ensaio para alterações exclusivamente documentais sem impacto na aplicação. Preservar relatório local. H10: execução reportada aprovada; conferência final do resumo/log e revisão operacional permanecem separadas. Instalação real, gravação do arquivo de backup fora do navegador, seleção/revogação de pasta, Safari físico, revisão de acessibilidade e desempenho físico não são comprovados pelo ensaio. Sem rollback remoto, publicação de produção ou mudança de versão.

## Mudança de schema v5 → v6 — lote CASH-0086–0091

O [CI 49289230530](https://github.com/maicongaldino/csharp-cash/actions/runs/49289230530) bloqueou corretamente o ensaio genérico: a versão anterior do aplicativo (develop `4bd6f17`) não abre o banco com user_version 6. A proteção de triagem continua integral. Não restaurar automaticamente o snapshot antigo sobre o banco atual: ele não contém as alterações posteriores à migração. Não editar user_version, eliminar a coluna nova ou copiar arquivos sobre a origem ativa.

Procedimento específico a validar em perfis descartáveis, com dados fictícios:

1. Criar e verificar cópia v5 antes de migrar; manter cópia externa intacta e conferir a recuperação no build anterior em origem isolada.
2. Atualizar para v6, conferir dados e nome de objetivo; gravar movimentações novas, exportar backup v6 cifrado e verificar restauração em perfil novo com build compatível.
3. Confirmar que o build anterior rejeita v6 sem modificar os dados. Se houver defeito após atualização, preservar a base v6 e preparar correção para frente com código compatível com v6; validar o novo candidato e recuperação offline. Não usar o build v5 como reversão direta.
4. Recuperação excepcional com snapshot v5 exige decisão explícita, preservação separada do banco/backup v6 e reconciliação das alterações posteriores. Não prometer conversão sem perda; não implementar downgrade automático.

A regressão SQLite cobre snapshots e preservação de registros em nível de banco; não equivale a ensaio no navegador, download real, rollback de infraestrutura ou autorização de publicação. Ensaio genérico negativo preservado no artefato 16752906554. Gate operacional permanece aberto até evidência específica. Sem alteração de workflows ou publicação.

### Validação complementar de recuperação no navegador

CI 49324989210 comprovou a regressão SQLite específica de snapshots v5/v6. O smoke obrigatório existente foi ampliado para restaurar a fixture v5 cifrada com CASHBKP1 via Worker/OPFS, registrar dados em v6, recuperar a cópia cifrada mais recente e reabrir o banco, conferindo hashes e valores. Novo CI pendente. A fixture é construída com migrations até 5, não com o binário anterior; não se declara atualização in-place, downgrade, download real ou rollback de infraestrutura aprovado. O procedimento excepcional e a proteção de triagem permanecem inalterados.

### Ensaio operacional de atualização e recuperação — 2026-12-14

O proprietário autorizou a publicação da próxima versão e confirmou as etapas do ensaio local com dados fictícios. O pacote de ensaio foi preparado com os candidatos homologados originais: v5 build `89320df4ed26ad63e7948398f8367479bee0ef22` (CD 48906397590) e v6 build `9f63cf5e50ab45741b20e6f71d7c713ca2d57557` (CD 49365242756). A saída fornecida pelo proprietário confirmou ambos os manifestos e o servidor local nas portas 4391 (atualização) e 4392 (v5 isolada).

Evidência humana reportada: preparação de registros e objetivo no v5, exportação e restauração do backup v5 na origem isolada; troca dos arquivos servidos na mesma origem 4391 para v6, migração com preservação dos registros e meta, edição do nome do objetivo, nova movimentação, recarga e exportação cifrada v6. O proprietário confirmou a conclusão e marcou os seis itens da última etapa: rejeição do backup v6 pelo build v5, preservação dos dados no v5, restauração do v6 em outro perfil descartável, conferência dos registros antigos e novos e do objetivo nomeado, e persistência após recarga. Evidência de execução reportada, não observação independente de cada ação; sem log detalhado ou versões exatas de navegador/SO.

CI 49390680733 aprovado: recuperação cifrada v5/v6 em WASM/OPFS, smoke offline, 144 combinações, 112 cenários Axe sem violações automáticas. PR #69 integrada em `3bbc95f7f32bcd578d77c7dbc83997fe48a2dd73`, mesma árvore `97493b47601302aa30b9543ee96ebbd3aa2be2d2` do candidato ensaiado; CD 49394385896 aprovado e recibo 16809612777 gerado. A reconciliação de ancestralidade não alterou arquivos.

Aceite operacional específico da atualização e recuperação v5/v6, conforme relato do proprietário e evidências automatizadas. O rollback direto v6 → v5 segue proibido; não editar o schema ou restaurar automaticamente uma cópia antiga. Correção para frente compatível com v6 é a estratégia de incidente. As verificações complementares físicas e manuais adiadas permanecem abertas. Não foi realizado rollback remoto nem publicação da v1.1.0.
