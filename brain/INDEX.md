# Project Brain — C#ASH

**Estado vigente — 2026-12-09.** PRs #33 e #34 integradas; develop `4a7117d` homologada, CI #271 e CD #48307469194 aprovados. Versão atual 0.0.1; objetivo v1.0.0. Consulte o [checkpoint de aceite da v1](infraestrutura/aceite-v1.md) antes de retomar. Os registros abaixo preservam a evolução histórica e não substituem esse checkpoint. Escopo funcional congelado; critérios humanos e autorização de produção ainda pendentes.

**Retomada da PR #33 em 2026-12-08.** O [CI #252](https://github.com/maicongaldino/csharp-cash/actions/runs/48069694407) aprovou `ffbc040`, incluindo três recargas offline. As evidências de confiabilidade, retirada dos pacotes e comparação visual estão em [CASH-0075](tarefas/CASH-0075.md), [CASH-0079](tarefas/CASH-0079.md) e [CASH-0080](tarefas/CASH-0080.md). O candidato passou no [ensaio local de reversão com base recuperada](tarefas/CASH-0077.md) e em [seis medições de 100 mil transações](tarefas/CASH-0073.md). Seguem pendentes as verificações manuais e em hardware real, a revisão operacional do artefato de reversão e a homologação.

Estado: aplicação local-first; Angular 22.3.2 e esbuild/Vite integrados em develop pela PR #19; fundação documental [CASH-0001](tarefas/CASH-0001.md) integrada. Padrões Git [CASH-0002](tarefas/CASH-0002.md) integrados com ressalvas administrativas. Baseline [CASH-0003](tarefas/CASH-0003.md) integrado; auditoria npm com vulnerabilidades preexistentes a tratar antes de publicação. Testes iniciais [CASH-0004](tarefas/CASH-0004.md) integrados. Validação Brain e CI [CASH-0005](tarefas/CASH-0005.md) integrados. Investigação SQLite [CASH-0031](tarefas/CASH-0031.md) integrada, decisão posterior aprovada em 2026-12-01: adotar SQLite WASM + OPFS e backup .db conforme ADR-0002; [CASH-0006](tarefas/CASH-0006.md) integrada. [CASH-0007](tarefas/CASH-0007.md) integrada. Lote de confiabilidade integrado: [CASH-0008](tarefas/CASH-0008.md), [CASH-0009](tarefas/CASH-0009.md) e [CASH-0010](tarefas/CASH-0010.md). Lote de modernização CASH-0011 a CASH-0016 integrado. Lote de experiência CASH-0017 a CASH-0025 integrado pela PR #20, squash eaa8937f02cb8e843b2096977e29c0799f7ed137, CI pré-merge 46942446657 aprovada (86 testes, 72 cenários responsivos, zero achados npm, bundle inicial 521,74 kB). CI pós-merge 46946671211 aprovada; homologação e cenários específicos pendentes. Lote portfólio CASH-0026 a CASH-0029 integrado pela PR #21, squash d4c4d00, CI pré-merge 46955597680 e pós-merge 46956290020 aprovadas. Lote [CASH-0032 a CASH-0047](roadmap/lote-amethyst-graphite.md) integrado na PR #22, squash cbd8254. [CASH-0048 — Obsidian Violet](tarefas/CASH-0048.md) integrado na PR #24 (6fd250c), CI pós-merge 47706755441 aprovado. [CASH-0049 — Simplificar navegação desktop](tarefas/CASH-0049.md) integrado em f957adc, CI pós-merge 47708434108 aprovado. [Lote CI/CD profissional e releases](roadmap/lote-ci-cd.md) CASH-0050 a CASH-0059 aprovado; homologação pela develop, produção ainda não autorizada. Angular 22 aprovado pelo proprietário em [ADR-0003](decisoes/ADR-0003.md). Execução contínua e squash merge em develop autorizados conforme AGENTS.md. Consulte somente as seções pertinentes.

- [produto](produto/INDEX.md)
- [arquitetura](arquitetura/INDEX.md)
- [features](features/INDEX.md)
- [design-system](design-system/INDEX.md)
- [padroes](padroes/INDEX.md)
- [infraestrutura](infraestrutura/INDEX.md)
- [roadmap](roadmap/INDEX.md)
- [operacao](operacao/INDEX.md)
- [brainstorm](brainstorm/INDEX.md)
- [decisoes](decisoes/INDEX.md)
- [tarefas](tarefas/INDEX.md)
- [templates](templates/INDEX.md)
- [Glossário](GLOSSARIO.md)
- [Pendências](PENDENCIAS.md)

- [Especificação premium](design-system/amethyst-graphite.md)

Lote CI/CD encerrado operacionalmente: PR #29, d7660da; CI 47750834268 aprovada (185 testes, 114 cenários, 36 hashes PWA, zero achados npm) e CD 47751396460 aprovada com reuso de artefato. Proteções administrativas, fallback operacional e produção pendentes. Proprietário aprovou [lote auditoria integral CASH-0060 a CASH-0083](roadmap/lote-auditoria-integral.md), iniciado pela limpeza conservadora e correções de cadastro. Preservar dados e não publicar produção.

Fechamento v1.0.0 aprovado: [ADR-0004](decisoes/ADR-0004.md) define backup externo criptografado, por acesso, pasta opcional, cinco cópias confirmadas, sem bloqueio financeiro. Manter o restante do roadmap de auditoria por lotes e reservar backend para evolução posterior. PR #32, CI #231 aprovada antes do novo incremento; não declarar publicação.

PR #32 integrada em `79cfc88`, após CI #234 e revisão independente. Homologação Cloudflare verificada no CD 47911153204, recibo 16101635537. O [CASH-0066](tarefas/CASH-0066.md) reúne evidências e pendências de compatibilidade. O próximo lote reúne acessibilidade, confiabilidade financeira e qualidade da experiência da v1.

Lote de qualidade retomado na branch `codex/CASH-0067-lote-qualidade` a partir de b892935. CASH-0068 e CASH-0072 receberam incremento de alternativas textuais, proteção de saída e consolidação de gravações; validação completa, axe-core, formulários restantes, compatibilidade e release continuam pendentes. Não abrir PR até consolidar revisão e validação local para economizar CI.

CASH-0072: revisão de rascunhos estendida a Fixos, Carteira e novo gasto; CASH-0068: runner opt-in axe preparado, instalação npm impedida por DNS neste ambiente. Não abrir PR parcial nem alterar lockfile manualmente; concluir validações em ambiente com checkout e dependências.

CASH-0076 iniciado: runner WebDriver local para Firefox/Safari/Chrome e ensaio de dois builds; triagem rollback reforçada, nove testes locais de triagem e identidade na versão final. [Matriz e gate de release](infraestrutura/compatibilidade-e-rollback.md). Navegadores reais, axe-core, revisão independente, CI e homologação continuam pendentes; não publicar produção.

Checkpoint de revisão após ee219f4: proteção de saída corrigida para liberar após gravação, guard Transações preserva navegação com rascunho ocioso, asserções de confirmação persistida e falha de restauração reforçadas. Nove testes rollback/metadados reexecutados e quatro estados isolados aprovados. Bloqueio de DNS/npm e ausência de navegadores/drivers impedem gate completo neste ambiente. Retomar pelo checkout local com dependências e revisão independente; não abrir PR sem validação consolidada. Ver CASH-0077 para continuidade.


Lote ativo PR #33 na branch codex/CASH-0067-lote-qualidade: CI #238 aprovado para cb5d26b, build merge f4a689cd. Chrome/Edge/Firefox e benchmark SQLite WASM/OPFS têm evidências anteriores no Brain; axe 45 cenários/zero violações/43 revisões manuais. Novo benchmark opt-in do histórico com heap/DOM e CPU simulada, roteiro manual de contraste (175 ocorrências) e retorno de rollback por recompilação do mesmo SHA preparados; ver CASH-0073, CASH-0068 e CASH-0077. Ensaios reais do incremento bloqueados neste ambiente, não declarar release pronta; continuar no Codex e preservar autorização específica de produção.

CI #239 aprovado em 59ea487. Revisão manual parcial das capturas CI #238 detectou sete combinações de contraste insuficiente no gráfico de categorias; corrigidas com rótulos de fundo opaco e asserção SVG no runner. Benchmark inicial de histórico passa a poder ser solicitado por etiqueta na PR, no mesmo CI e sem novo build. Resultados do incremento pendentes, preservar demais critérios e não publicar produção.

CI #242 aprovado em e0ba8ff. Contraste dos rótulos validado e benchmark 1k medido (873 ms até pintura; 2235 ms com CPU 4x). Evidência de long tasks motivou paginação de 50 linhas do histórico, mantendo filtros/totais/gráficos/CSV completos. Novo CI deve comparar 1k e medir 10k. Safari, revisão humana, rollback integral e demais gates permanecem pendentes; sem produção.


CI #244 aprovado em 5b58649 (45 cenários axe, zero violações, 42 revisões manuais). Histórico paginado validado com 1k normal/4x e 10k normal: pintura 106,3/201/138,8 ms; 2.552 nós DOM. PR #33 segue em andamento. Próximo CI opt-in mede 10k/4x, 50k e 100k normal/4x e ensaia rollback de três builds reais em Chrome, isolado do candidato de promoção, conforme CASH-0073/0077. Repetição controlada, dispositivo físico, Safari e revisão manual ainda não comprovados. Não publicar produção.


## Continuidade vigente da PR #33

CI #245 aprovado em 347b7d1, build 642994af. O [benchmark](tarefas/CASH-0073.md) passou nos oito cenários de 1k/10k/50k/100k e CPU 1x/4x, com 50 linhas renderizadas, CSV integral e pintura de 100k em 134,2/403,5 ms. O [rollback](tarefas/CASH-0077.md) local completo de três builds passou em Chrome, sem apagar dados ou cache. Axe: 45 cenários, zero violações, 42 revisões manuais (174 ocorrências); [roteiro](infraestrutura/revisao-manual-acessibilidade.md) atualizado com contraste medido dos diálogos. Diagnósticos aprovados não precisam rodar em cada push.

Lote de continuidade: descoberta de suítes e alinhamento test:publicacao/CI (CASH-0075), inventário diagnóstico de módulos/dependências/CSS/scripts (CASH-0082), revisão de dependências e legados (CASH-0079/0080/0081), nomenclatura de rota (CASH-0074), revisão visual parcial (CASH-0071) e guias vigentes (CASH-0083). Dois testes novos passaram isoladamente em Node22/TS5.8, validação completa e baseline real pendentes. Não excluir dependências/CSS/legados sem prova nem editar lockfile manualmente. Agrupar as correções evidenciadas, sem CI a cada ajuste. Permanecem pendentes revisão humana, Safari macOS/iOS, dispositivo físico, repetições e memória total, revisão independente final e homologação. Produção e versão de release seguem bloqueadas pelos critérios de aceite e autorização específica.

CI #246 aprovado em `841e957`, build `b65706b`; [auditoria registrada na PR](https://github.com/maicongaldino/csharp-cash/pull/33#issuecomment-7516791517). Inventário aprimorado (CASH-0082), quatro testes RED/GREEN e cinco aprovados isoladamente, documentação ativa corrigida (CASH-0083), demais achados registrados em CASH-0079/0080/0081/0075. DNS impede checkout completo, npm e build; não houve remoção de dependências, CSS ou ferramentas históricas. Próximo incremento em checkout real: limpeza comprovada, regenerar lockfile por npm, revisão visual e CI consolidado. Não publicar produção.

CI #247 aprovado em `5d81d7f`. CASH-0081: limpeza estrutural de 13 arquivos históricos, cinco aliases npm e exclusão obsoleta do tsconfig, após revisão dos 65 arquivos ativos de ferramentas/testes e quatro workflows. Snapshots preservados no Git e links no Brain; CI do novo incremento pendente. Sem alterar src, lockfile ou pipelines. Material/CDK e CSS permanecem pendentes de ambiente completo. Produção não autorizada.

CI #248 aprovado em `5c6a04e`, build `d14b227`. CASH-0079/0080: retirada do import do tema Material, seis overrides e 12 classes CSS sem referência literal, preservando cinco ramos ativos de seletores agrupados, tokens e 11 keyframes. Evidências e limitações nas tarefas; comparação visual posterior pendente. O lockfile e os pacotes permanecem inalterados até npm real em ambiente com checkout. CI #248 valida a limpeza estrutural anterior; não valida o novo CSS. Sem publicação ou mudança de versão.

CI #249 (`401a99b`, build `7e7a4ab`) aprovou build e 36 hashes PWA; CSS 179,28 → 70,96 kB (−60,4%) e total inicial 640,84 → 532,51 kB (−16,9%). Falhou test:app em reload após gravação offline, tela banco ocupado, sem prova de perda de dados. Priorizar confiabilidade: espera limitada de 2 s por lock exclusivo, cancelamento de pedido pendente, cinco testes isolados aprovados e regressões em smoke real/recargas. Ver CASH-0072/0075/0076. Não remover dependências nem promover enquanto CI estiver vermelho; comparação visual e npm real pendentes. Nenhuma alteração de schema, backup, workflow ou versão.

CI #250 (`26828b3`): smoke SQLite WASM/OPFS real passou, incluindo transição com lock pendente; 81 testes de infraestrutura e demais gates executados passaram, mas test:coverage/typecheck falharam por TS2314 e TS18048 em dois arquivos de teste. Corrigidas assinaturas e propriedade opcional, cinco testes isolados aprovados novamente. Nenhuma alteração no código de produção; aguardar CI do incremento para validar TypeScript 6, build, recargas offline e capturas. Remoção Material/CDK permanece bloqueada por npm/lockfile autêntico e gates da release.

CI #255 aprovado em `4ab6f9f`; feedback do proprietário exige refinar o aviso recolhível (CASH-0066/0067). Incremento mantém a central e política de backup, retira o aviso do fluxo, amplia a superfície e anima o próprio elemento até o sino. Novas asserções de geometria e continuidade; validação renderizada pendente. Sem merge ou publicação.

CI #256: movimento e estabilidade passaram, axe reprovou dois cenários por nome acessível do aviso. Refinamento CASH-0066: título/instrução como nome acessível, trajetória de 1 s ascendente e curva até o sino e pulso de 360 ms ao receber o aviso, com teste de continuidade e contador. Sem alteração de política de backup ou publicação; CI do novo incremento pendente.

CI #257: falha Prettier, build não executado. Corrigir quatro literais decimais e adicionar diagnóstico de trajetória no elemento html (CASH-0066), sem alterar a duração ou ignorar movimento reduzido. Relato de ausência de movimento no navegador do proprietário ainda exige diagnóstico. Sem publicação.

CI #258 falhou em cinco TS4111 no DOMStringMap do aviso. Corrigidos acessos por colchetes, preservando tipagem estrita; reprodução mínima local aprovada após correção. CI completo e avaliação visual pendentes.

CI #259 aprovado em `f147e0a`; proprietário confirmou que movimento reduzido do Windows explicava o aviso sem trajetória. Aprovada preferência global de animações (CASH-0071/0067/0066): serviço local, CSS, aviso, gráficos, rolagem e configuração com três opções. Regra pura aprovada isoladamente, testes integrados preparados; CI e revisão visual pendentes. Sem alteração financeira ou publicação.

CI #260: build e smoke passaram, demonstração falhou em seletor CDP com aspas inválidas. Corrigidos os seletores e padronizada a Aparência com `PainelComponent` reutilizável também em Restaurar (CASH-0071), preservando preferências e dados. Testes de geometria e capturas nos dois temas preparados; novo CI e revisão visual pendentes.

CI #262 aprovado em `b07ea2f`; refinamento CASH-0071: central lateral/bottom sheet, histórico em visão separada, preferências em Configurações e limites da Carteira visíveis. Regra anti-accordion no AGENTS/guia. Restam opções Fixos, redefinição de senha de backup e dados de gráficos, a revisar conforme função. Novo CI e avaliação visual pendentes.

CI #263: build e smoke aprovados; demonstração falhou pela lista antiga de seções visíveis em Configurações. Teste atualizado para incluir todas as abas e verificar exclusividade e link ativo; predicado isolado com DOM simulado aprovado. Novo CI pendente.

CI #264: demonstração funcional executada, Axe reprovou duas ocorrências de nome acessível do botão de dispensa. Corrigido texto visível. Implementados os três pontos restantes do inventário (menu compartilhado de Fixos, redefinição do backup em diálogo com confirmação e dados de gráficos em diálogo acessível). Testes e documentação atualizados; novo CI e revisão visual pendentes.

CI #265: ESLint reprovou um import de Fixos por formatação Prettier. Corrigida a quebra de linha indicada no log; novo CI pendente.

CI #266: quatro ocorrências Axe de área rolável da tabela dos gráficos sem foco de teclado; relatório conferido. Ajustado `corpoFocavel` e centralizado fechamento externo dos diálogos/offcanvas via diretiva compartilhada, preservando rascunhos/ocupação. Testes de gesto simulados e parser aprovados; execução integral pendente.

CI #267 aprovado em `053a130`: 238 testes de regras/unitários/migrations/infraestrutura sem falhas, 54 combinações smoke/60 demonstração, 56 axe/zero violações/49 entradas manuais (174 alvos). Três artefatos e 37 hashes PWA conferidos; 63 capturas inspecionadas em mosaicos. Achado responsivo a 320 px corrigido em cabeçalho compartilhado e abas, com nova asserção de palavras inteiras. Revisão direcionada e triagem parcial de contraste documentadas; Chromium local bloqueado. Próximo CI com inventário opt-in para consolidar baseline. PR permanece draft, sem merge/publicação até validação do incremento.

PR #33 integrada em develop `2fbe718`, CI #269 aprovado; CD #48211089405 reportou sucesso. Novo incremento CASH-0066: aprimorar campos de senha de backup em componente compartilhado, política de criação central e compatibilidade com senhas anteriores; revisão humana da release permanece pendente. Nova branch/PR para develop, sem publicação em produção.

Safari iOS: proprietário confirmou abertura e funcionamento, com Dashboard renderizado; registramos evidência parcial no aceite e CASH-0076. Ajuste de centralização do aviso mobile em CASH-0066, mantendo desktop e trajetória. Novo CI e confirmação física pendentes; nenhum aceite integral de Safari.

CI #272 aprovado para a centralização do aviso mobile. Proprietário aprovou refinamento da jornada de senha após captura Safari: componente compartilhado em duas etapas, uma para desbloqueio, modal desktop/tela imersiva mobile e ação de download após geração. Três fluxos migrados, testes e capturas preparados; novo CI e revisão física pendentes. PR #35 mantém o lote, sem produção.

CASH-0084: repositório público, CD #48437525961 aprovado na tentativa 5. Lote de governança inclui MIT, contribuição, política de segurança, Dependabot e auditoria do histórico; revisão de dados pessoais e configurações administrativas ainda pendentes. Preservar `master` como branch padrão/estável e `develop` como integração; não renomear nem criar `main`. Apagar branches temporárias somente após auditoria e comprovação de integração. Sem produção.

CASH-0084: CI #274 e auditoria histórica #1 aprovadas em `58cd284`; Gitleaks sem achados, revisão privada de metadados de autoria, binários, imagens, logs e artefatos ainda necessária. Rulesets consultados sem configuração encontrada. Manter PR #36 e preservar as duas branches permanentes conforme decisão do proprietário. Sem produção.

CASH-0084: PR #36 integrada em `54ec4de`; CI #275, auditoria #2 e CD 48682919749 aprovados. Ruleset 29243583 ativo, Pages desativado, branches antigas locais/remotas removidas, segurança nativa habilitada e primeiro CodeQL aprovado em master. Dependabot abriu PRs #37–#46 contra master legada; revisão dos lockfiles registrada na tarefa. Aguardam nova auditoria da develop, CodeQL develop, revisão privada integral e version updates na branch padrão. Não fechar governança integral nem promover produção.


Aceite v1.0.0 retomado após PR #47: develop `ee1dbc9`, CI #276 e CD 48691864271 aprovados, recibo/candidato conferidos (43 SHA-256, 37 SHA-1). Axe 64 cenários, 59 entradas manuais: correção semântica da jornada de senha (CASH-0066/0068) preparada, novo CI pendente. Ver [checkpoint](infraestrutura/aceite-v1.md). Encerrar PRs Dependabot obsoletas após integração autorizada da release na master, conforme CASH-0084. Sem produção.


CASH-0077: PR #48 homologada em `c861045`, CI #277/CD 48693021496 aprovados, identidade de artefatos conferida. Novo diagnóstico de rollback por recibos preserva gate de ancestralidade e integrações comprovadas; testes CI pendentes. Revisão parcial de contraste e seis PNG históricos registrada; logs/artefatos, CodeQL develop e critérios humanos pendentes. Manter encerramento das PRs Dependabot obsoletas após release autorizada. Sem produção.

CI #278 aprovado no primeiro incremento CASH-0077; reforço na mesma PR #49 para verificar os ZIPs por digest antes da extração, com regressões adicionais. Novo CI e diagnóstico real pendentes; nenhuma alteração no deploy.


CASH-0077/CASH-0084: PR #49 homologada em `a1fcfea`, CI #279 e CD 48696191085 aprovados; triagem real do par anterior passou no Windows. Novo modo de ensaio isolado com recibos, builds originais e base recuperada preparado; CI/execução real pendentes. Auditoria local Actions reportou 614 ok, 18 candidatos a e-mail; revisão privada, binários, JSON completo/CodeQL e critérios humanos pendentes. Sem produção; manter Dependabot para reconciliação autorizada.


CASH-0077: PR #50 integrada em `3d38276`, CI #280 (243/243) e CD 48716350901 aprovados. Executor local v2 reportado pelo proprietário com sete etapas OK em Node 26.13.1/ChromeDriver 158.0.8127.107, CDs 48716350901/48696191085; resumo e log ainda não inspecionados. Consolidado [aceite v1](infraestrutura/aceite-v1.md) com rodada humana focada, sem flexibilizar gates. Não repetir diagnósticos por alterações documentais. Versão 0.0.1 e master intactas; manter reconciliação Dependabot após release autorizada.

CASH-0028/0029: revisão final do README e galeria automatizada no workflow existente de release. Capturas locais fictícias aprovadas e inspecionadas. A publicação e a validação dos links da galeria aguardam a primeira release estável autorizada. Ver [registro do lote](tarefas/CASH-0028.md).

CASH-0028/0029: PR #52 integrada e `0050bbe` homologado pelo [CD 48806970353](https://github.com/maicongaldino/csharp-cash/actions/runs/48806970353). Recibo, SHA-256 dos dois ZIPs e do candidato, 37 hashes PWA e conteúdo publicado por HTTPS conferidos. Versão `0.0.1`. Ver [evidências da homologação](tarefas/CASH-0028.md#homologação-da-pr-52--2026-12-11).

Aceite v1.0.0: sete aprovações do proprietário consolidadas na [matriz de aceite](infraestrutura/aceite-v1.md#aceite-humano-consolidado--2026-12-11), com checklist restrito às lacunas de evidência. O README agora lista Web Locks como requisito do navegador para a exclusividade do banco.

CASH-0030/0077/0084: ponta `fbfee22` homologada no CD 48819421303, com recibo e conteúdo HTTPS conferidos. Proprietário aprovou adiar as verificações complementares e usar localmente o preparador existente quando os gates forem satisfeitos. Restam evidência da pasta física, conferência do relatório de rollback e controles de produção. Ver [revisão de encerramento](tarefas/CASH-0030.md#revisão-de-encerramento--2026-12-11).

CASH-0030: proprietário autorizou preparar a v1.0.0 com o ensaio de rollback reportado e a validação física complementar de pasta de backup adiada. Ver [aceite formal](infraestrutura/aceite-v1.md#aceite-formal-para-preparar-a-v100--2026-12-11). A autorização específica de promoção e publicação será solicitada com a candidata homologada.


CASH-0084: PR #55, CI 48828960759 e CD 48823215628 tentativa 2 aprovados; token de homologação individual Editor validado. Merge bloqueado por dois apontamentos CodeQL em ferramentas. Corrigir em lote único na develop, validar regressões e CodeQL, re-homologar a mesma versão 1.0.0 e retomar a PR #55; master intacta e produção ainda não publicada.

CASH-0084: PR #56 integrada em 3d2112e (250 testes aprovados). CD 48833088392, CI 48833105235 e auditoria aprovados. CodeQL da PR #55 reporta alerta médio #1 remanescente, detalhado pelo proprietário. Corrigir construção de código do teste de rascunhos com argumentos CDP estruturados; revalidar antes de promover. Versão 1.0.0 preservada.
