#!/usr/bin/env bash
set -euo pipefail

# Diagnóstico opt-in em runner descartável. Não publicar nem substituir o candidato da CI.
[[ "${GITHUB_ACTIONS:-}" == true ]] || { echo 'Use apenas no diagnóstico da CI.' >&2; exit 1; }
: "${CASH_ROLLBACK_BASE:?}" "${GITHUB_SHA:?}" "${RUNNER_TEMP:?}"
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
node tools/publicacao/validar-rollback.mjs "$GITHUB_SHA" "$CASH_ROLLBACK_BASE"

raiz="$(pwd)"
atual="$raiz/frontend/dist/csharp-cash"
metadados="$raiz/frontend/src/app/core/metadados-build.json"
temporario="$(mktemp -d "$RUNNER_TEMP/cash-rollback-XXXXXX")"
anterior="$temporario/anterior"
retorno="$temporario/retorno"
relatorio="$raiz/.test-build/rollback-ci"
mkdir -p "$relatorio"
cp "$metadados" "$temporario/metadados-original.json"
driver_pid=''
limpar() {
  local resultado=$?
  trap - EXIT
  if [[ -n "$driver_pid" ]]; then
    kill "$driver_pid" 2>/dev/null || true
    wait "$driver_pid" 2>/dev/null || true
  fi
  cp "$temporario/metadados-original.json" "$metadados" || resultado=1
  if [[ -d "$anterior/.git" || -f "$anterior/.git" ]]; then
    git worktree remove --force "$anterior" || resultado=1
  fi
  rm -rf -- "$temporario"
  exit "$resultado"
}
trap limpar EXIT

# O artefato promovido pode ter SHA sintético de outra PR. Compilar o ancestral real.
git worktree add --detach "$anterior" "$CASH_ROLLBACK_BASE"
[[ "$(git -C "$anterior" rev-parse HEAD)" == "$CASH_ROLLBACK_BASE" ]]
workspace="$anterior"
if [[ -f "$anterior/frontend/package.json" ]]; then workspace="$anterior/frontend"; fi
node --input-type=module - "$CASH_ROLLBACK_BASE" "$workspace" <<'NODE'
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { criarMetadadosEnsaioLocal } from './frontend/tools/publicacao/metadados-build.mjs';
const [commit, diretorio] = process.argv.slice(2);
writeFileSync(
  resolve(diretorio, 'src/app/core/metadados-build.json'),
  JSON.stringify(criarMetadadosEnsaioLocal(commit), null, 2) + '\n',
);
NODE
(
  cd "$workspace"
  npm ci --strict-peer-deps --strict-allow-scripts --no-audit
  npm run build -- --configuration production
)
anterior_build="$workspace/dist/csharp-cash"
node frontend/tools/publicacao/cache-cloudflare.mjs "$anterior_build"
node frontend/tools/publicacao/validar-pwa-candidato.mjs "$anterior_build"
node tools/publicacao/integridade-candidato.mjs gerar "$anterior_build" "$relatorio/anterior.sha256"
cp "$anterior_build/metadados-build.json" "$relatorio/anterior.json"

# A recompilação do mesmo HEAD precisa de manifesto e identidade novos.
# A saída fica fora de dist; não substituir, mutar ou reaproveitar o candidato de promoção.
node frontend/tools/publicacao/metadados-build.mjs
npm --prefix frontend run build -- --configuration production --output-path "$retorno"
if [[ ! -f "$retorno/index.html" && -f "$retorno/browser/index.html" ]]; then
  retorno="$retorno/browser"
fi
cp "$temporario/metadados-original.json" "$metadados"
node frontend/tools/publicacao/cache-cloudflare.mjs "$retorno"
node frontend/tools/publicacao/validar-pwa-candidato.mjs "$retorno"
node tools/publicacao/integridade-candidato.mjs gerar "$retorno" "$relatorio/retorno.sha256"
cp "$retorno/metadados-build.json" "$relatorio/retorno.json"
cp "$atual/metadados-build.json" "$relatorio/atual.json"
node tools/publicacao/integridade-candidato.mjs verificar "$atual" frontend/dist/SHA256SUMS.txt

driver="$(command -v chromedriver || true)"
if [[ -z "$driver" && -n "${CHROMEWEBDRIVER:-}" ]]; then
  driver="$CHROMEWEBDRIVER/chromedriver"
fi
[[ -n "$driver" && -x "$driver" ]] || { echo 'ChromeDriver indisponível no runner.' >&2; exit 1; }
"$driver" --version
"$driver" --port=9515 --allowed-ips=127.0.0.1 > "$relatorio/chromedriver.log" 2>&1 &
driver_pid=$!
for tentativa in {1..30}; do
  if curl --fail --silent --max-time 2 http://127.0.0.1:9515/status >/dev/null; then break; fi
  kill -0 "$driver_pid"
  sleep 1
done
curl --fail --silent --max-time 2 http://127.0.0.1:9515/status
echo
node tools/testes/executar-compatibilidade.mjs chrome 9515 "$atual" "$anterior_build" "$retorno"
node tools/publicacao/integridade-candidato.mjs verificar "$atual" frontend/dist/SHA256SUMS.txt
