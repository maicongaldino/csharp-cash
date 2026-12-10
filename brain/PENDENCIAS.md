# Pendências
- Validar build, lint, versões, testes e estado da publicação existente.
- Implementar SQLite WASM/OPFS aprovado; validar lock entre abas, falhas, navegadores e PWA antes de publicar.
- Substituir persistência antiga e validar inicialização, backup/restauração .db; não apagar armazenamento legado automaticamente.
- Garantir centavos inteiros e migrations SQL; importação legada dispensada.
- Confirmar proteção de branches, checks e fluxo Pages.
- Homologação humana e revisão visual pendentes. Não há autorização de publicação.

- CASH-0002: proteção remota de master/develop, configuração de squash/exclusão automática e checks obrigatórios dependem de acesso administrativo; hooks locais não garantem proteção remota. Avaliar pre-commit de lint/formatação após baseline.

- CASH-0003: npm ci reportou 86 vulnerabilidades (5 críticas, 39 altas, 35 moderadas, 7 baixas); investigar dependências afetadas e alcance real em CASH-0011/CASH-0016. Bloquear publicação até resolução dos riscos relevantes. Atualizar actions com runtime depreciado em CASH-0005.

## Revisão em 2026-12-02

- As pendências históricas de implementação SQLite, backup/restauração e precisão monetária foram tratadas nos lotes integrados; CI 46942446657 confirma validações automatizadas, zero achados npm e 86 testes. Não equivale a homologação universal.
- PR #20 integrada em develop, eaa8937. CI pós-merge não confirmada; manter gate nas próximas PRs.
- Validar instalação nativa, atualização entre builds distintos, revisão visual renderizada, leitores de tela, zoom e cenários específicos de CRUD/pagamento/exclusão. Redesign futuro em [DESIGN.md](../DESIGN.md).
- Preparar pipeline controlado, sem publicar; aprovação de publicação continua necessária.

## Lote portfólio e redesign
- PR #21 integrada em develop (d4c4d00), CI pré e pós-merge aprovadas. Pipeline sem deploy, demonstração e README integrados.
- Redesign CASH-0032 a CASH-0047 planejado; feedback inteligente local, acessibilidade e revisão renderizada em cada tarefa. Homologação humana, matriz real de navegadores e publicação permanecem pendentes.

## Conciliação do redesign

- PR #23 integrada em develop no commit 5c93949; CI 47023737868 aprovada. Preservar IDs originais da PR #22 e incorporar requisitos premium, sem entregar duas interfaces intermediárias.
- Validar apenas a composição definitiva e as pendências funcionais. Ver [lote unificado](roadmap/lote-amethyst-graphite.md).

## Encerramento Amethyst Graphite

- CI 47119448303 aprovada no HEAD 08d93c2; 72 combinações de responsividade, acessibilidade automatizada, SQLite/PWA e interações premium. PNGs do README serão substituídos pelo proprietário; artefato 15726394845 disponível temporariamente. Ver CASH-0042.
- Detecção do navegador de testes multiplataforma preparada; validar CI e execução real Windows. Revisão de tema claro renderizado, zoom 200%, leitor de tela, toque físico e homologação humana ainda não comprovadas.
- Revisar critérios individuais, registrar integração somente após merge real. CASH-0030/publicação permanece condicionada à autorização específica.

## Atualização 2026-12-07
CI/CD e homologação Cloudflare encerradas operacionalmente pela PR #29; Pages não é destino ativo. Pendências anteriores de implantação e vulnerabilidades npm são históricas, não achados atuais. Proteção administrativa, fallback real, release oficial e revisão independente permanecem pendentes. Novo [lote de auditoria integral e limpeza](roadmap/lote-auditoria-integral.md) aprovado: integridade financeira, backups compatíveis, segurança, acessibilidade, UX, performance e código morto. Não alterar produção.

## Estado vigente — 2026-12-09

PRs #33 e #34 integradas; CI #271 e CD 48307469194 aprovados. A homologação de `4a7117d` está comprovada pelo recibo e pelos hashes. As pendências atuais de release estão no [checklist único de aceite](infraestrutura/aceite-v1.md). As observações antigas deste arquivo são históricas; não reabrir Pages, Dexie ou o redesign por causa delas. Manter compatibilidade real, revisão humana de acessibilidade, desempenho/memória em aparelho físico, revisão operacional de rollback e aprovação de produção em aberto. Sem novas funcionalidades.
