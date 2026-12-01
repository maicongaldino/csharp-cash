# CI/CD

## Integração contínua
Workflow `ci.yml` (CI — Qualidade e Build), job `validar-aplicacao` (Validação da aplicação). Executa em PR e push para develop: instalação determinística, versões, Brain, testes Git/Brain, testes unitários, smoke real da persistência vigente, tipagem, ESLint, build e tamanho. Permissões somente leitura, timeout explícito e nenhum deploy. Manter todos os checks obrigatórios para integração; não ocultar falhas.

## Convenções
Arquivos e IDs de jobs em kebab-case com finalidade explícita; nomes de workflows, jobs e steps claros, em português natural com termos técnicos consolidados. Manter CI separado de CD. Não criar pipelines permanentes para investigações temporárias; preservar scripts reproduzíveis e evidências no Brain. Dividir jobs apenas quando houver benefício concreto de isolamento, paralelismo ou diagnóstico. Alterações de nomes de checks exigem verificar regras de proteção antes de integrar.

## Histórico
CASH-0005 integrou baseline.yml, checkout/setup-node v5 e checks na execução 46578450636. CASH-0031 concluiu a investigação SQLite; scripts permanecem em tools/spikes/sqlite, sem job permanente. A execução 46644843556 passou na segunda tentativa; primeira falhou ao iniciar Chrome/DevTools, sem alteração de código. Smoke SQLite definitivo substituirá o smoke legado conforme CASH-0006; não confundir investigação com testes do produto. Vulnerabilidades existentes devem ser tratadas antes da publicação. Proteções administrativas continuam pendentes.
