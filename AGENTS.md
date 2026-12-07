# AGENTS.md — C#ASH

Leia brain/INDEX.md, a tarefa autorizada e somente documentos e código pertinentes. Planejamento não autoriza implementação. Preserve alterações existentes. Antes de executar, confira branch, dependências, critérios e escopo; implemente, teste, atualize Brain e entregue. O proprietário autorizou execução contínua das tarefas elegíveis do roadmap alinhado, com revisão, testes e squash merge em develop sem confirmação individual. Avance conforme dependências e critérios de aceite. Corrija falhas antes da integração; não contorne checks. Pare quando houver bloqueio real ou decisão fora do escopo aprovado. A autorização abrange substituição do banco e backup conforme ADR-0002 aprovada em 2026-12-01; outras mudanças arquiteturais relevantes, publicação, operações destrutivas e recursos pagos exigem aprovação específica.

Aplicação exclusivamente frontend, local-first, offline-first, sem backend, autenticação ou infraestrutura paga. Cloudflare Workers Static Assets com Wrangler é o único destino ativo; não manter configuração, build ou testes específicos de outra hospedagem. Adotar SQLite WASM + OPFS em Worker, migrations SQL, centavos inteiros e backup .db conforme brain/decisoes/ADR-0002.md. Proprietário informou ausência de usuários e dispensou importação legada; não apagar automaticamente armazenamento antigo. Remover Dexie e persistência financeira localStorage/JSON do caminho ativo. Não publicar ou contratar serviços sem aprovação.

KISS, SOLID, DRY, YAGNI, Clean Code, segurança, performance, acessibilidade e portabilidade. Angular standalone, feature-first, sem any ou supressões indevidas. Português natural para negócio, inglês para termos técnicos consolidados. Consulte brain/padroes/nomenclatura.md.

Gitmoji, branches numeradas, commits coesos, PR para develop, squash após revisão e checks. Não fazer force push nem merge direto em master. Não registrar segredos ou dados financeiros reais. Não declarar testes, homologação ou publicação sem evidência.

## Continuidade
Atualize o Markdown da tarefa a cada incremento: mudanças, arquivos, decisões, testes efetivamente executados, resultados, bloqueios e próximo passo. Ao retomar, confira branch e diff. Atualize documentação afetada no mesmo PR.

## Interfaces
Consulte brain/design-system/qualidade-ux-ui.md antes de alterar UI. Use Impeccable quando disponível, registre limitações, valide interface renderizada, acessibilidade e responsividade na própria tarefa. Não deixe defeitos conhecidos para auditoria final.

## Qualidade de código e infraestrutura
Revisar nomenclatura, responsabilidades, arquitetura, tipagem e formatação dos arquivos alterados antes de integrar. Aplicar o padrão Prettier do projeto e verificar ESLint, sem reformatação global fora do escopo. Workflows e jobs devem indicar finalidade, seguir [CI/CD](brain/infraestrutura/ci-cd.md) e evitar etapas experimentais permanentes. Não declarar formatação ou validação executada sem evidência.

## Execução em lotes
O proprietário aprovou agrupar implementações relacionadas e revisões em lotes maiores, com um CI completo após o lote e squash merge por lote após checks e critérios satisfeitos. Evitar solicitar confirmação a cada incremento. Manter uma branch e uma PR por lote coerente de tarefas, com critérios e evidências separados por tarefa, respeitar dependências e registrar limitações reais; não flexibilizar validações para acelerar. Só interromper por bloqueio real, decisão fora do escopo ou necessidade de novo ciclo de CI.

## Lote ativo

CI/CD CASH-0050 a CASH-0059 encerrada operacionalmente após PR #29 (d7660da), CI 47750834268 e CD 47751396460 aprovadas; ressalvas administrativas e release oficial registradas. Executar [lote CASH-0060 a CASH-0083](brain/roadmap/lote-auditoria-integral.md) por grupos coerentes, CASH-0078 homologada na PR #30 (40e8e3c), CI 47754615505 e CD 47755116389 aprovadas. Grupo CASH-0060/0061/0062 integrado na PR #31, 0cbb5e1; CI 47759992244 e CD 47760336245 aprovadas. Grupo atual CASH-0063 e início de CASH-0064 na branch feature/CASH-0063, schema v3 incremental e preservação de histórico. Próximo incremento: data efetiva e competência separadas, condições históricas. Preservar dados locais, migrations, PWA, checks, UX responsiva e endereço de homologação. Não apagar dados, alterar arquitetura ou publicar produção; não iniciar CASH-0030 sem autorização específica. Remover código morto somente após conferir referências diretas e indiretas; não alterar lockfile manualmente.

## Fechamento v1.0.0
Decisão aprovada em 2026-12-07: [ADR-0004](brain/decisoes/ADR-0004.md) substitui exportação .db por backup externo criptografado .cashbackup e frequência agendada por verificação por acesso; pasta opcional, últimas cinco cópias automáticas confirmadas, sem impedir uso. Banco ativo SQLite e restauração .db legada permanecem. Congelar funcionalidades, concluir confiabilidade, acessibilidade, compatibilidade e release. Não publicar produção sem autorização específica. Preservar fluxo de CI por lotes.
