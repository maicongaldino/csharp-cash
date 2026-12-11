# Aceite da v1.0.0 — checkpoint de 2026-12-09

## Decisão vigente

Congelar funcionalidades. A versão homologada é **0.0.1**, candidata funcional à futura v1.0.0, não uma release publicada. Não alterar SemVer, criar tag, release, promover a branch de produção ou ativar deploy de produção antes dos gates de [CASH-0077](../tarefas/CASH-0077.md) e [CASH-0030](../tarefas/CASH-0030.md). Os resultados abaixo se referem à identidade exata informada; não atribuir validações antigas ao candidato atual.

## Evidências confirmadas

| Item | Evidência |
| --- | --- |
| Integração | PRs #33 e #34 integradas em develop; HEAD `4a7117dc71db3ea3801536842a6f167c27cf5a7b` |
| Qualidade | [CI #271](https://github.com/maicongaldino/csharp-cash/actions/runs/48303876778): 240 testes (36 regras, 100 unitários, 23 migrations, 81 infraestrutura), sem falhas; 54 combinações smoke e 60 demonstração; 56 cenários Axe sem violações automáticas; 49 entradas de revisão manual pendentes; zero vulnerabilidades npm reportadas |
| Homologação | [CD 48307469194](https://github.com/maicongaldino/csharp-cash/actions/runs/48307469194) aprovado; reaproveitamento do candidato, publicação e verificação HTTPS e integridade aprovados |
| Recibo | [Artefato 16285998890](https://github.com/maicongaldino/csharp-cash/actions/runs/48307469194/artifacts/16285998890); versão 0.0.1, commit integrado, árvore `8441a76b063bc56270dd9efec3c0625721acc4ee`, build `dcf45859597b1c5015cc8184ba5d006722fc180d`, execução de build 48303876778, PR #34 |
| Pacote | [Artefato 16286111732](https://github.com/maicongaldino/csharp-cash/actions/runs/48307469194/artifacts/16286111732); 43/43 SHA-256 dos arquivos e 37/37 SHA-1 do ngsw.json recalculados localmente, conjuntos de arquivos idênticos; digest do manifesto coincide com recibo |
| Histórico | master `cd68aa59ad22e9fbeb1dcac0301152fd016d78b0` (0.0.1) é ancestral de develop; 34 à frente e 0 atrás na comparação da data |

Digests SHA-256 conferidos dos ZIPs: candidato `754548805b6b39ad75d3abef4ef22e0d9a5c05637ce6d5afc3e4cdbf98c025ed`; recibo `b18ffd395500902d4bfb69d2851e51c28d85125c7628a831f25605eb299743dc`. SHA-256 de SHA256SUMS.txt `4d1d09d09506972f2fcd53fe8d99927b31c8de1666b6af274fd2f0496d3c8f98`. Recibo registra verificação em 2026-12-09T13:01:06.442Z.

Os ensaios anteriores em Chrome, Edge e Firefox e a reversão com base recuperada estão em [CASH-0076](../tarefas/CASH-0076.md) e [CASH-0077](../tarefas/CASH-0077.md); o benchmark de 100 mil transações (medianas de pintura 73,7 ms e 353,7 ms com CPU 4x) está em [CASH-0073](../tarefas/CASH-0073.md). Não inferir desempenho físico, memória total, compatibilidade universal ou aceite WCAG desses números.

## Roteiro humano único

Usar exclusivamente dados fictícios, perfis de navegador novos e separados dos dados pessoais. Não limpar dados de perfis reais, não desabilitar proteções e não alterar o ambiente de produção. Endereço de homologação: [C#ASH](https://csharp-cash-homologacao.baseweb.workers.dev/). Conferir a versão e identidade do build em Configurações → Sobre antes de registrar evidência. Se o candidato mudar, registrar o novo SHA e repetir os casos afetados.

| ID | Ambiente e jornada | Resultado esperado | Estado inicial |
| --- | --- | --- | --- |
| H01 | Chrome e Edge desktop: seis telas, claro/escuro, criar registros, recarregar e abrir segunda aba | Valores persistem; exclusividade protege o banco; nenhum corte ou perda silenciosa | Pendente no candidato físico |
| H02 | Chrome/Edge: instalar PWA, abrir instalada, testar offline e retornar online | Ícones, identidade, gravação e reabertura offline corretos | Pendente |
| H03 | Chrome/Edge: backup manual com senha de teste que atende à política, confirmação e mostrar/ocultar; baixar o arquivo real; restaurar em perfil descartável diferente | Arquivo externo íntegro; senha correta restaura; senha errada não altera registros; arquivo anterior continua restaurável | Pendente |
| H04 | Navegador que suporta pasta: autorização real, recusa/revogação, cinco cópias confirmadas após alterações e desbloqueio por sessão | Permissões preservadas, nunca apagar arquivo alheio, cópia anterior mantida em falha; sem travar uso | Pendente |
| H05 | Firefox atual: executar runner e jornada manual de backup/cache; verificar instalação disponível | Persistência, exclusividade, offline e exportação/restauração; alternativa manual quando pasta não suportada | Pendente no candidato |
| H06 | Safari macOS: runner e testes reais de instalação quando disponível, backup e VoiceOver | Mesma integridade, navegação e alternativa acessível | Pendente; sem dispositivo neste ambiente |
| H07 | Safari iOS: Adicionar à Tela de Início, abrir PWA, gravar, recarregar, ficar offline e exportar/importar via Arquivos | Dados persistentes, acesso por toque e alternativa manual funcional | Parcial: proprietário confirmou funcionamento no Safari e exibiu Dashboard com aviso de backup; instalação, offline, backup e identidade exata ainda não comprovados |
| H08 | Teclado, zoom 200%, reflow e leitores de tela em ambiente real; revisar 49 entradas Axe por alvo/estado | Foco visível, rótulos, erros, ações, contraste e alternativa dos gráficos utilizáveis | Pendente/parcial; ver roteiro específico |
| H09 | Aparelho físico mais lento: histórico grande com fixture fictícia, três amostras por condição e memória total observada pelo sistema | Sem perda de registros; paginação, CSV e interações corretas; registrar tempos, memória e falhas reais | Pendente |
| H10 | Revisão operacional de rollback com artefatos imutáveis e compatibilidade da base recuperada | Triagem ancestral, schema, SW e dados; procedimento revisado sem deploy remoto | Pendente no candidato final |

Os passos detalhados, comandos existentes e critérios por navegador permanecem no [protocolo de compatibilidade e rollback](compatibilidade-e-rollback.md), no [roteiro de acessibilidade](revisao-manual-acessibilidade.md) e no [benchmark](../tarefas/CASH-0073.md). H08 não é aprovação genérica por ausência de violações: cada alvo relevante e estado interativo deve ter evidência. Registrar versão exata do SO/navegador e dispositivo, SHA, data, tema, viewport/zoom, modo aba/PWA, resultado esperado/observado, falhas e evidência fictícia. Usar status aprovado, falhou ou não executado.

**Limitação verificada em 2026-12-09:** Chromium 144.0.7559.96 neste ambiente bloqueou a navegação ao candidato real servido em loopback com `ERR_BLOCKED_BY_ADMINISTRATOR`. O ensaio em perfil descartável foi encerrado sem alterar a política. Não foi uma falha comprovada da aplicação. Não há Firefox/Safari ou drivers correspondentes instalados aqui; os ensaios físicos e humanos exigem ambiente adequado. Não registrar aprovação por simulação ou capturas estáticas.

## Ordem de encerramento

1. Coletar os resultados humanos acima em um único lote e corrigir somente regressões comprovadas.
2. Consolidar os registros nas tarefas CASH-0066/0068/0073/0076/0077 e a decisão de aceite; integrar documentação/ajustes com os checks normais.
3. Quando os critérios de release estiverem satisfeitos, executar o workflow existente **Preparar release**, incremento major, para propor v1.0.0 em branch separada. Conferir package.json, lockfile, CHANGELOG e identidade da versão; obter CI e CD do candidato versionado. Não usar o recibo de 0.0.1 como autorização da versão 1.0.0.
4. Revisar o candidato e solicitar autorização explícita de produção. O workflow de validação de release exige identidade da árvore, versão, recibo e controles administrativos. Não modificar esses gates.

Nenhuma alteração funcional ou de produção é necessária apenas para registrar este checkpoint.

### Evidência física de Safari iOS — 2026-12-09

O proprietário confirmou funcionamento no Safari do iPhone e enviou captura da aba Início em tema escuro, com dados exibidos, navegação inferior e aviso de backup. A captura não comprova versão exata do navegador/build, instalação PWA, persistência após recarga, offline, restauração ou animação concluída. Identificou desalinhamento horizontal do aviso em relação ao viewport. Correção restrita ao CSS mobile de `AvisoRecolhivelComponent`: margens automáticas e dois insets horizontais iguais; sem transform adicional, preservando trajetória, safe area e posição desktop. Asserções de centralização e margem desktop acrescentadas ao runner. Novo CI e conferência visual no Safari pendentes. Não armazenar a captura com registros financeiros no repositório.

### Refinamento após evidência física

O proprietário aprovou a jornada dedicada de senha após observar o formulário longo no Safari iOS. PR #35 inclui correção de centralização e nova composição de criação/desbloqueio/exportação; repetir H03/H04/H07 afetados no novo candidato, incluindo teclado aberto, retorno de foco, cancelamento, geração e download. CI #272 aprovado para o ajuste anterior; novo CI do refinamento pendente. Não registrar aceite por protótipo.


## Checkpoint pós-PR #47 — 2026-12-10

Develop `ee1dbc930dd8c64a9000ac7054b85b2889403f70`, versão 0.0.1; CI #276 e [CD 48691864271](https://github.com/maicongaldino/csharp-cash/actions/runs/48691864271) aprovados. [Recibo 16477945599](https://github.com/maicongaldino/csharp-cash/actions/runs/48691864271/artifacts/16477945599) e [candidato 16476833567](https://github.com/maicongaldino/csharp-cash/actions/runs/48691864271/artifacts/16476833567) baixados; SHA-256 dos ZIPs coincide com API, 43/43 hashes SHA-256 e 37/37 hashes SHA-1 PWA recalculados, conjunto de arquivos idêntico ao manifesto e digest `ce512d047cd999dc1c8ef50d36aa2d21a0cc9cc8cab67bf04b8de0aff4d4293d` coincide com recibo. Árvore `b8e54d2d411fe6f3ab847e4b72eced3d37995f5e`, build `7c4ff2e5d4c0d04c69cc4af6673d43a1d1448795`, CI 48691126159. Master ancestral, develop 37 à frente e zero atrás. CI reportou zero vulnerabilidades nas duas auditorias npm; Axe 64 cenários, zero violações automáticas, 59 entradas manuais (51 contraste e oito ARIA). Correção semântica do progresso da senha no próximo lote; conferir novo relatório e repetir H03/H04/H07/H08. Todos os gates humanos e operacionais não comprovados continuam pendentes. Não preparar versão ou publicar antes dos critérios e autorização.

Após integração autorizada da release na master, reconciliar alertas e encerrar as PRs Dependabot obsoletas (atualmente #37–#46), remover branches associadas e verificar version updates; não descartar vulnerabilidades que persistam. Ver CASH-0084.


PR #48 homologada em `c861045`, CI #277 e CD 48693021496 aprovados. Recibo e candidato conferidos (43 SHA-256, 37 SHA-1). Axe: 64 cenários, zero violações automáticas, oito entradas ARIA resolvidas, 51 de contraste/176 alvos restantes. Triagem de rollback de artefatos homologados em implementação (CASH-0077); não substitui ensaio real. Validações humanas ainda pendentes; nenhuma alteração de versão ou produção.


Checkpoint PR #49: CI #279 242/242, CD 48696191085 aprovado em `a1fcfea`, artefatos conferidos. Triagem real 48693021496 → 48691864271 aprovada pelo proprietário; runner `--homologado` preparado para ensaio do par mais recente com base fictícia recuperada, sujeito a CI e teste real. H10 segue pendente. Revisão manual/compatibilidade física/CodeQL e governança ainda abertas. Sem alteração de versão ou produção.


## Ensaio operacional homologado — execução reportada pelo proprietário

[PR #50](https://github.com/maicongaldino/csharp-cash/pull/50) integrada em develop `3d38276d1782c186dd1ab1da38577b169c1e8027`. [CI #280](https://github.com/maicongaldino/csharp-cash/actions/runs/48715792040): 243 testes aprovados, zero falhas, zero vulnerabilidades npm reportadas em ambas as auditorias, Axe 64 cenários sem violações automáticas e 51 entradas de contraste a revisar. [CD 48716350901](https://github.com/maicongaldino/csharp-cash/actions/runs/48716350901) aprovado com candidato reutilizado, publicação e integridade HTTPS verificadas.

O proprietário executou o executor local v2 no Windows com Node v26.13.1, npm 11.20.0, ChromeDriver 158.0.8127.107 e GitHub CLI autenticado. As sete etapas (worktree, dependências, identidade local, build, cache, PWA e ensaio) reportaram OK, sem deploy. O código do executor foi conferido: fixa o SHA integrado acima, CDs 48716350901/48696191085 e exige os marcadores REVERSAO_ANTERIOR_OK, ROLLBACK_LOCAL_OK e COMPATIBILIDADE_OK antes de registrar status final aprovado. A saída informada não contém falha. Evidência positiva reportada para atualização, reversão e retorno local com fixture recuperada, reabertura offline e identidade. O JSON final e o log detalhado permanecem com o proprietário; não atribuir inspeção independente desses arquivos. Node local diferente da CI v24.22.2; ensaio operacional, não reprodução exata do ambiente CI. [Registro da execução](https://github.com/maicongaldino/csharp-cash/pull/50#issuecomment-7622904315).

Não repetir o ensaio para alterações exclusivamente documentais sem impacto na aplicação. Preservar relatório local. H10: execução reportada aprovada; conferência final do resumo/log e revisão operacional permanecem separadas. Instalação real, gravação do arquivo de backup fora do navegador, seleção/revogação de pasta, Safari físico, revisão de acessibilidade e desempenho físico não são comprovados pelo ensaio. Sem rollback remoto, publicação de produção ou mudança de versão.


## Encerramento focado — próximos testes humanos

O proprietário pediu simplificar o fechamento e evitar novos scripts e testes complementares sem necessidade. Agrupar as evidências humanas em uma única rodada, aproveitando as automatizadas já aprovadas. Não modificar critérios de aceite existentes nem declarar itens não executados aprovados. Priorização para a próxima rodada:

- H01/H02: homologação em perfil novo, verificar seis telas, temas, criar movimentação fictícia, recarregar, segunda aba, instalação PWA e reabertura/gravação offline.
- H03/H04: baixar arquivo .cashbackup efetivo, restaurar em outro perfil com senha errada e correta; selecionar pasta descartável, verificar cópias e revogação sem excluir arquivos alheios.
- H05/H06/H07: registrar compatibilidade real Firefox/Safari e limitações de dispositivos disponíveis; no iPhone verificar instalação, persistência, offline e Arquivos.
- H08/H09: revisão manual de teclado, zoom, contraste e leitor de tela; registrar desempenho e memória em dispositivo físico mais lento. Não afirmar conformidade WCAG nem desempenho universal com base no CI.
- H10: preservar resultado reportado do executor e conferir relatório final, sem repetir o ensaio por mera mudança de documentação.
- CASH-0084: ler relatório de auditoria já produzido, conferir 18 ocorrências de e-mail e CodeQL develop; revisão privada de imagens/binários ainda aberta. Não divulgar valores ou descartar alertas ativos.

Se algum critério for inviável, registrar a limitação e obter decisão explícita do proprietário sobre escopo de suporte/adiamento antes de preparar a release. Não iniciar novo lote de funcionalidades, não alterar SemVer, criar tag ou publicar produção enquanto os gates aplicáveis estiverem abertos. Após os critérios e revisão, usar o workflow Preparar release major e solicitar autorização específica para promoção à master; reconciliar Dependabot #37–#46 após a release autorizada.
