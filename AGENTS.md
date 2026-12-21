# AGENTS.md — C#ASH

Leia brain/INDEX.md, a tarefa autorizada e somente documentos e código pertinentes. Planejamento não autoriza implementação. Preserve alterações existentes. Antes de executar, confira branch, dependências, critérios e escopo; implemente, teste, atualize Brain e entregue. O proprietário autorizou execução contínua das tarefas elegíveis do roadmap alinhado, com revisão, testes e squash merge em develop sem confirmação individual. Avance conforme dependências e critérios de aceite. Corrija falhas antes da integração; não contorne checks. Pare quando houver bloqueio real ou decisão fora do escopo aprovado. A autorização abrange substituição do banco e backup conforme ADR-0002 aprovada em 2026-12-01; outras mudanças arquiteturais relevantes, publicação, operações destrutivas e recursos pagos exigem aprovação específica.

A versão publicada permanece exclusivamente frontend, local-first, offline-first, sem backend, autenticação ou infraestrutura paga. A arquitetura de destino aprovada está no [roadmap full-stack](brain/roadmap/evolucao-full-stack-multiplataforma.md) e na [ADR-0010](brain/decisoes/ADR-0010.md). O lote A é exclusivamente estrutural; não antecipar backend, autenticação ou proxy. As decisões de destino não autorizam contratação, produção nem implementação sem o escopo aprovado. Cloudflare Workers Static Assets com Wrangler é o único destino ativo; não manter configuração, build ou testes específicos de outra hospedagem. Preservar SQLite WASM + OPFS em Worker, migrations SQL, centavos inteiros e backup externo .cashbackup conforme brain/decisoes/ADR-0002.md e ADR-0004.md. Proprietário informou ausência de usuários e dispensou importação legada; não apagar automaticamente armazenamento antigo. Remover Dexie e persistência financeira localStorage/JSON do caminho ativo. Não publicar ou contratar serviços sem aprovação.

KISS, SOLID, DRY, YAGNI, Clean Code, segurança, performance, acessibilidade e portabilidade. Angular standalone, feature-first, sem any ou supressões indevidas. Português natural para negócio, inglês para termos técnicos consolidados. Consulte brain/padroes/nomenclatura.md.

Gitmoji, branches numeradas, commits coesos, PR de trabalho para develop, squash após revisão e checks. Promoção release/vX.Y.Z → master e sincronização pós-release → develop exigem merge commit. Não fazer force push nem push direto em master. Não registrar segredos ou dados financeiros reais. Não declarar testes, homologação ou publicação sem evidência.

## Workspace

Execute comandos Angular em `frontend/` ou use `npm --prefix frontend` na raiz. Git, Brain e orquestração de release usam Node diretamente conforme [testes locais](brain/infraestrutura/desenvolvimento-local/testes.md).

## Continuidade
Atualize o Markdown da tarefa a cada incremento: mudanças, arquivos, decisões, testes efetivamente executados, resultados, bloqueios e próximo passo. Ao retomar, confira branch e diff. Atualize documentação afetada no mesmo PR.

## Interfaces
Consulte brain/design-system/qualidade-ux-ui.md antes de alterar UI. Use Impeccable quando disponível, registre limitações, valide interface renderizada, acessibilidade e responsividade na própria tarefa. Não deixe defeitos conhecidos para auditoria final.

## Organização de conteúdo
Evitar accordions (`details/summary`) e expansões verticais como padrão de navegação ou organização de ações. Preferir painéis visíveis, abas para visões equivalentes, menus para ações contextuais e diálogos adaptativos para fluxos focados. Preferências permanentes pertencem a Configurações, não a modais operacionais. Não esconder informações essenciais nem remover alternativas acessíveis. Ao revisar uma tela, substituir expansões desnecessárias de acordo com a função, preservando foco e comportamento.

Diálogos e offcanvas devem permitir fechamento por clique/toque no fundo, além de Escape e do botão de fechar. Reutilizar a diretiva `FundoDialogoDirective`; o gesto deve começar e terminar fora, sem atravessar a área interna. Encaminhar a solicitação ao mesmo fluxo de fechamento, respeitando operações em curso e confirmação de descarte de rascunhos; clicar fora de uma confirmação equivale a cancelar, nunca confirmar.

## Reutilização obrigatória de componentes
Antes de criar ou alterar uma interface, verificar os componentes existentes. Se um componente será utilizado em mais de uma tela ou feature, **é obrigatório criar ou extrair um componente compartilhado e reutilizá-lo**; não duplicar templates, estilos ou comportamento entre telas. Componentes genéricos de UI pertencem a `frontend/src/app/design-system/components`; componentes compartilhados com responsabilidade funcional pertencem a `frontend/src/app/shared/components`. Componentes exclusivos de uma feature permanecem nela. Manter contratos explícitos, composição, acessibilidade, responsividade e tipagem estrita; regras de negócio permanecem nas features ou serviços responsáveis. Evitar abstrações especulativas para reutilização apenas hipotética. No code review, conferir reaproveitamento e extrair duplicações relacionadas ao escopo antes de concluir a tarefa. Consulte [componentes](brain/design-system/componentes.md).

## Qualidade de código e infraestrutura
Revisar nomenclatura, responsabilidades, arquitetura, tipagem e formatação dos arquivos alterados antes de integrar. Aplicar o padrão Prettier do projeto e verificar ESLint, sem reformatação global fora do escopo. Workflows e jobs devem indicar finalidade, seguir [CI/CD](brain/infraestrutura/ci-cd.md) e evitar etapas experimentais permanentes. Não declarar formatação ou validação executada sem evidência.

## Execução em lotes
O proprietário aprovou agrupar implementações relacionadas e revisões em lotes maiores, com um CI completo após o lote e squash merge por lote após checks e critérios satisfeitos. Evitar solicitar confirmação a cada incremento. Manter uma branch e uma PR por lote coerente de tarefas, com critérios e evidências separados por tarefa, respeitar dependências e registrar limitações reais; não flexibilizar validações para acelerar. Só interromper por bloqueio real, decisão fora do escopo ou necessidade de novo ciclo de CI.

## Lote ativo

A v1.0.0 foi publicada (tag v1.0.0, master c7f48e9, [CD 48908210870](https://github.com/maicongaldino/csharp-cash/actions/runs/48908210870)). Lote estrutural anterior: PR #62, integrada e homologada. Migração CSS moderno e Tailwind 4.3.5: PR #64, homologada em `a63cb96`. PR #65 integrada em `4bd6f17` e [CD homologado](https://github.com/maicongaldino/csharp-cash/actions/runs/48977930149). Lote de inteligência financeira [CASH-0086–0091](brain/roadmap/lote-inteligencia-financeira.md) concluído. CASH-0093 consolidada na v1.1.2; manutenção e melhorias futuras conforme Pendências. Uma branch e uma PR por lote; preservar dados, PWA, segurança e candidato promovível. Superpowers/Impeccable orientam o trabalho; requisitos, planejamento e evidências ficam no Brain, sem documentação paralela. Não publicar em produção sem autorização específica. Consulte [CASH-0074](brain/tarefas/CASH-0074.md).

## Registro histórico do fechamento v1.0.0
Decisão aprovada em 2026-12-07: [ADR-0004](brain/decisoes/ADR-0004.md) substitui exportação .db por backup externo criptografado .cashbackup e frequência agendada por verificação por acesso; pasta opcional, últimas cinco cópias automáticas confirmadas, sem impedir uso. Banco ativo SQLite e restauração .db legada permanecem. Congelar funcionalidades, concluir confiabilidade, acessibilidade, compatibilidade e release. Não publicar produção sem autorização específica. Preservar fluxo de CI por lotes.

## Formatação vigente
Use `frontend/.prettierrc.json` como fonte única: dois espaços, LF, aspas simples em TS, atributos HTML em linhas separadas e parser Angular nos templates. `npm --prefix frontend run format` formata código e configurações ativos; `npm --prefix frontend run format:check` verifica sem escrever. Não formatar lockfiles, evidências históricas ou artefatos gerados. O baseline deve ser produzido com o Prettier fixado, não por regex, antes da PR consolidada. Preserve contratos de formatação ao extrair componentes.

## Padrões C# vigentes
A solução `backend/Cash.slnx` segue [padrões C#](brain/padroes/csharp.md), [ADR-0006](brain/decisoes/ADR-0006.md) e `backend/.editorconfig` (4 espaços, LF, namespaces file-scoped alinhados às pastas, chaves obrigatórias e `System.*` primeiro), com `AnalysisLevel=latest-recommended`, `EnforceCodeStyleInBuild=true` e `TreatWarningsAsErrors=true` em `backend/Directory.Build.props`. Manter `Program.cs` enxuto, Minimal APIs separadas por funcionalidade, métodos coesos, XML summaries objetivos em português, testes independentes e migrations históricas intactas. Validar com `dotnet format Cash.slnx --verify-no-changes`, `dotnet build Cash.slnx -c Release` e as três suítes (`Cash.UnitTests`, `Cash.ArchitectureTests` e `Cash.IntegrationTests`).

## Estilos vigentes

Folhas próprias em CSS moderno, globais ou junto ao componente (`styleUrl`), conforme [padrão de componentes](brain/design-system/componentes.md#estilos-por-componente). Preservar ordem global, tokens CSS dinâmicos, especificidade, temas, movimento reduzido e responsividade. Migração para CSS moderno e Tailwind 4.3.5 homologada em [CASH-0080](brain/tarefas/CASH-0080.md). No lote [CASH-0085](brain/tarefas/CASH-0085.md), comparar com develop homologada `a63cb96` (CI #315), sem redesign, sem relaxar testes e sem publicar produção.

## Publicação vigente — CASH-0093

Gitflow simplificado validado nas v1.1.1 e v1.1.2: develop/master permanentes, release/vX.Y.Z temporária e PR de sincronização pós-release. Sem staging. Consultar [guia operacional](brain/infraestrutura/publicacao.md) antes de preparar ou publicar. Produção exige autorização específica e aprovação do Environment producao; não contornar gates, não recriar imagens e não promover bytes diferentes. Homologação automática em develop, reservada durante release ativa, com GitHub Environment homologacao operacional em develop e release/v* (CD 49953577437 e 49961020384). Manter somente os dois interruptores administrativos permanentes; CASH_FLUXO_RELEASE_V2 foi removida do workflow e sua exclusão administrativa foi confirmada pelo proprietário após a v1.1.2. Não reexecutar workflows históricos dependentes da flag. Consultar [pendências](brain/PENDENCIAS.md); não criar ambiente, mudar credenciais ou workflows administrativos sem autorização específica. Preservar dados locais, schema 6, merge commit na promoção/sincronização e uma release ativa por vez.
