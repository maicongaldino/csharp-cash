# Pendências
- Validar build, lint, versões, testes e estado da publicação existente.
- Investigar SQLite WASM/OPFS em hospedagem estática, concorrência e compatibilidade; manter Dexie até decisão explícita.
- Reproduzir riscos de inicialização, backup e restauração; preservar dados existentes.
- Definir precisão monetária e estratégia de migração de dados.
- Confirmar proteção de branches, checks e fluxo Pages.
- Homologação humana e revisão visual pendentes. Não há autorização de publicação.

- CASH-0002: proteção remota de master/develop, configuração de squash/exclusão automática e checks obrigatórios dependem de acesso administrativo; hooks locais não garantem proteção remota. Avaliar pre-commit de lint/formatação após baseline.

- CASH-0003: npm ci reportou 86 vulnerabilidades (5 críticas, 39 altas, 35 moderadas, 7 baixas); investigar dependências afetadas e alcance real em CASH-0011/CASH-0016. Bloquear publicação até resolução dos riscos relevantes. Atualizar actions com runtime depreciado em CASH-0005.
