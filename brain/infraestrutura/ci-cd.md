# CI/CD

## Integração contínua
Workflow `ci.yml` (CI — Qualidade e Build), job `validar-aplicacao` (Validação da aplicação). Executa em PR e push para develop: instalação determinística, versões, Brain, testes Git/Brain, testes unitários, smoke real da persistência vigente, tipagem, ESLint, build e tamanho. Permissões somente leitura, timeout explícito e nenhum deploy. Manter todos os checks obrigatórios para integração; não ocultar falhas.

## Convenções
Arquivos e IDs de jobs em kebab-case com finalidade explícita; nomes de workflows, jobs e steps claros, em português natural com termos técnicos consolidados. Isolar CI e CD em jobs distintos, liberando credenciais de publicação apenas no passo de deploy. Não criar pipelines permanentes para investigações temporárias; preservar scripts reproduzíveis e evidências no Brain. Dividir jobs apenas quando houver benefício concreto de isolamento, paralelismo ou diagnóstico. Alterações de nomes de checks exigem verificar regras de proteção antes de integrar.

## Histórico
CASH-0005 integrou baseline.yml, checkout/setup-node v5 e checks na execução 46578450636. CASH-0031 concluiu a investigação SQLite; scripts permanecem em tools/spikes/sqlite, sem job permanente. A execução 46644843556 passou na segunda tentativa; primeira falhou ao iniciar Chrome/DevTools, sem alteração de código. Smoke SQLite definitivo substituirá o smoke legado conforme CASH-0006; não confundir investigação com testes do produto. Vulnerabilidades existentes devem ser tratadas antes da publicação. Proteções administrativas continuam pendentes.

Lote de modernização: auditoria npm separa dependências completas e omitindo dev, lista severidade, origem, intervalo e correção sugerida. Diagnóstico não bloqueia integração só pela contagem histórica de achados, mas falha em erro de execução/resposta inválida. Publicação permanece bloqueada até tratamento dos riscos relevantes. `npm run test:coverage` executa os mesmos testes unitários com relatório experimental Node dos arquivos empacotados; não é cobertura de fontes Angular completas. Não há redução dos checks anteriores.

Ensaio temporário de atualização Angular (CASH-0011) na PR do lote: job isolado, checkout do head, acesso somente leitura, sem deploy/push. Gerar alterações das migrations e lockfile no runner e revisar antes de aplicar à branch; remover job temporário após migração, manter script reproduzível. Node atual do CI de produto permanece até aplicar lockfile atualizado.

Atualização: ensaio 46813919811 aprovado; alterações aplicadas em 0a1866e. Node do job principal atualizado para 22.22.3 e job temporário removido. A CI definitiva deve validar npm ci, lint, cobertura, builds e smokes diretamente com Angular 22; preservar os scripts históricos do ensaio.

CI 46893623163 e 46894233099 aprovadas com esbuild/Vite, npm ci --strict-peer-deps e npm audit --audit-level=low obrigatórios. Perfil production,subdiretorio preserva saída plana. Auditoria passou de diagnóstico para gate; investigar achados futuros, sem downgrade/force automático.

Ambiente atualizado: Node 24.22.2, npm 11.19.1, checkout/setup-node v7 e @types/node 24.19.4; CI 46908596272 aprovada. Instalação estrita de peers e scripts de dependências: npm ci --strict-peer-deps --strict-allow-scripts. Política allowScripts no manifesto, por versão exata; revisar upgrades antes de renovar permissões. Gate de scripts ainda em validação. Sem alteração de publicação.

Lote de experiência: PR #20, execução 46923566007 identificada diretamente na API por ID, embora a consulta filtrada por commit/branch não a retornasse. Após commit 94e348d (correção de cache da marca), consulta de runs sem filtro e check-runs do head ainda não localizaram execução. Para facilitar revalidação, acrescentados evento ready_for_review (mantendo opened/synchronize/reopened) e workflow_dispatch; execução manual depende de workflow presente na branch padrão e permissões do GitHub. Todos os gates, permissões e isolamento de deploy preservados; não presumir que o ajuste corrige a causa do atraso de disparo.

CASH-0026: CI prepara candidato Pages apenas após sucesso integral, com SHA do commit no nome e SHA256SUMS.txt. Nenhum job de deploy ou permissão de publicação. Fallback 404.html copia index sem alteração de hash; .nojekyll preserva assets. Retenção 30 dias; antes de publicar, arquivar separadamente o último artefato aprovado e plano de rollback, com backup SQLite e verificação de compatibilidade de schema. A publicação e configuração do Pages permanecem fora da autorização. CI pendente.

## Homologação estática Cloudflare

O proprietário autorizou uma URL pública de homologação em workers.dev pelo GitHub Actions em 2026-12-05. O build Angular usa a raiz, com manifesto e service worker. O Worker serve apenas arquivos estáticos, mantém o fallback de SPA e não possui bindings. O banco SQLite permanece no navegador.

A CI sem credenciais arquiva o build do mesmo commit após todos os checks. O job de publicação baixa esse artefato, verifica os arquivos esperados, rejeita bancos, mapas de código e arquivos .env, roda o dry run e envia o pacote com o SHA como tag. O CLI está em um pacote isolado com versão e lockfile fixos. As Actions do job usam SHAs completos, dispõem apenas de leitura e o token é passado somente ao comando de publicação.

O job usa a variável de repositório `CASH_DEPLOY_HOMOLOGACAO`, desativada por padrão, e aceita pushes de uma única branch por vez. A variável opcional `CASH_HOMOLOGACAO_BRANCH` seleciona a branch do lote ou develop, com a branch do lote como padrão. O job compara o SHA com a ponta da branch antes de publicar. A execução manual também exige a opção de publicar. A branch padrão precisa conter o workflow para o GitHub oferecer o acionamento manual. Produção, master e divulgação seguem separados. Configurar `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN_HOMOLOGACAO` em Actions Secrets. O nome `CLOUDFLARE_API_TOKEN_PRODUCAO` fica reservado para o fluxo futuro de produção, com credencial separada. Usar token restrito ao Worker para atualizações, após o primeiro provisionamento autorizado na conta.

O dry run sem credenciais e a auditoria do CLI fazem parte da CI. Após publicar, a pipeline compara os bytes de HTML inicial e rota direta, manifestos da PWA e WASM com o artefato testado. Consulte o [guia de operação](hospedagem.md).


## Versionamento de releases

A versão estável segue SemVer (MAJOR.MINOR.PATCH), com fonte única em package.json e lockfile sincronizado. O footer desktop e Configurações > Sobre exibem a versão compilada, inclusive offline. Homologação não incrementa a versão estável a cada push; a identificação exata do build permanece no SHA/tag e execução do deploy. A branch de produção atualmente é `master` (não existe `main`); CI também prevê eventual renomeação. Antes de abrir ou atualizar uma PR de release, executar `npm version patch --no-git-tag-version` (ou minor/major conforme impacto) e commitar ambos os manifestos. A CI verifica formato, coerência do lockfile e versão estritamente superior à base em PRs para master/main. Não cria tags, não incrementa em reexecuções, não publica produção automaticamente. A futura publicação de produção deve depender desse gate e usar a versão do artefato validado, com tag v<versão> única. A política de proteção e o fluxo de produção ainda precisam ser ativados na release autorizada (CASH-0030).

## Revisão aprovada — 2026-12-06
[Plano CASH-0050 a CASH-0059](../roadmap/lote-ci-cd.md) prevalece sobre as referências históricas à branch temporária e à execução de Pages em toda PR. O workflow preserva o check obrigatório Validação da aplicação (agregador): qualidade/build/smoke e captura obrigatórios; portabilidade integral em PR para master/main ou quando solicitada manualmente; testes unitários Pages e versão em toda execução. Arquiva o candidato de raiz e SHA256SUMS.txt (fora dos assets) após testes; capturas e deploy verificam o mesmo candidato. Apenas push develop ou execução manual nessa branch com publicar_homologacao podem publicar, e somente quando CASH_DEPLOY_HOMOLOGACAO=true. A antiga variável de branch deixa de ser consultada. CLI cf fixado continua até migração verificável. O deploy não altera origem nem dados. Resumo informa versão, commit e digest. CI remoto pendente.

O script tools/publicacao/sugerir-versao.mjs propõe incremento, não altera arquivos nem cria tags. Recebe versão estável e incremento explícito, ou auto e um array JSON de mensagens de commit pela entrada padrão. Gitmoji feat=minor, fix/perf=patch; manutenção sem incremento; BREAKING CHANGE=major; revert e desconhecidos exigem revisão. Release candidata, metadados de build, changelog e promoção ainda serão implementados. Sem produção automática.
