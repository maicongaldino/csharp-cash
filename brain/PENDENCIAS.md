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

## Após PR #21

- PR #21 integrada em develop, d4c4d002643d0a7ccd8b2b56c9898ad8de2d2b10; CI pré-merge 46955597680 verde. Capturas fictícias representativas incluídas no README. Não comprova homologação em Pages nem CI pós-merge.
- Redesign aprovado para planejamento em [lote CASH-0032 a CASH-0041](roadmap/lote-amethyst-graphite.md). Corrigir navegação mobile, fundo de gráficos e aproveitamento ultrawide; validar todos os estados, temas e interação.
- Publicação CASH-0030 exige autorização específica; não executar como parte do redesign.
