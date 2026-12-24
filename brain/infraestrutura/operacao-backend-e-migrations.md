# Guia operacional: Backend .NET, Migrations e CI/CD

Guia passo a passo para executar localmente o backend `Cash.Api`, gerar e aplicar migrations PostgreSQL/Supabase com segurança, rodar a CI, publicar a imagem Docker imutável no Northflank e conectar o proxy Cloudflare de homologação ([ADR-0006](../decisoes/ADR-0006.md), [ADR-0009](../decisoes/ADR-0009.md), [ADR-0010](../decisoes/ADR-0010.md) e [matriz de ambientes](homologacao-fullstack.md)).

## 1. Rodar o backend e os testes localmente

Pré-requisitos: `.NET SDK 10` (ver `backend/global.json`) e `Docker` em execução.

```powershell
# 1) Verificar formatação, compilar em Release e rodar testes unitários e arquiteturais
Set-Location backend
dotnet restore Cash.slnx
dotnet format Cash.slnx --verify-no-changes --no-restore
dotnet build Cash.slnx -c Release --no-restore
dotnet test tests/Cash.UnitTests -c Release --no-build
dotnet test tests/Cash.ArchitectureTests -c Release --no-build

# 2) Subir PostgreSQL 18 Alpine descartável e rodar todos os testes de integração
$cid = docker run -d --rm -e POSTGRES_DB=cash_test -e POSTGRES_PASSWORD=fixture_ci -p 127.0.0.1::5432 postgres:18-alpine
$porta = (docker port $cid 5432/tcp).Split(':')[-1]
$env:CASH_TEST_DB = "Host=127.0.0.1;Port=$porta;Database=cash_test;Username=postgres;Password=fixture_ci"
dotnet test tests/Cash.IntegrationTests -c Release --no-build
docker rm -f $cid
```

### Verificar a imagem Docker local (mesmo gate da CI)

```sh
docker build -t cash-api:local backend
docker run --rm --entrypoint id cash-api:local -u
# Deve retornar UID > 0 (ex.: 1654, nunca 0/root)
docker run --rm --entrypoint sh cash-api:local -c 'ls /app/*Tests.dll 2>/dev/null && exit 1 || exit 0'
# Deve sair com código 0 (nenhum assembly de teste no container)
```

---

## 2. Criar, revisar e regenerar migrations EF Core

**Regra permanente:** migrations **nunca** rodam no startup do `Cash.Api`. Toda evolução de banco é versionada em `backend/src/Cash.Infrastructure/Migrations/` e consolidada no script idempotente [cash-idempotente.sql](../../backend/migrations/cash-idempotente.sql). Migrations históricas já aplicadas não podem ser editadas.

### Criar uma nova migration

Execute a partir de `backend/` (com `dotnet-ef` instalado):

```sh
dotnet ef migrations add NomeDaMigration \
  --project src/Cash.Infrastructure \
  --startup-project src/Cash.Api \
  --output-dir Migrations
```

### Regenerar o script SQL idempotente revisado

```sh
dotnet ef migrations script --idempotent \
  --project src/Cash.Infrastructure \
  --startup-project src/Cash.Api \
  --output migrations/cash-idempotente.sql
```

> **Verificação obrigatória:** `Cash.IntegrationTests` executa `ScriptIdempotenteVersionado_DeveCorresponderExatamenteAsMigrationsDaSolucao`. Se o arquivo `backend/migrations/cash-idempotente.sql` divergir das migrations EF Core, a CI falha automaticamente.

---

## 3. Aplicar migrations em homologação (PostgreSQL / Supabase)

Nunca use a role `cash_app` (runtime) nem a conta `postgres` (superuser) para rotina diária de deploy quando puder usar uma role dedicada de migração (`NOSUPERUSER`).

### Preparação única das roles no banco de homologação

Execute **uma única vez** com a conexão administrativa inicial do projeto Supabase:

```sql
-- 1) Role dedicada de migração (sem SUPERUSER)
CREATE ROLE cash_migrator LOGIN PASSWORD '<SENHA_FORTE_MIGRADOR>' NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- 2) Role restrita de runtime da API (sujeita a RLS)
--    O script cash-idempotente.sql concede permissões apenas ao escopo necessário de cash_app.
CREATE ROLE cash_app NOLOGIN;
CREATE ROLE cash_api_runtime LOGIN PASSWORD '<SENHA_FORTE_RUNTIME>' NOSUPERUSER NOCREATEDB NOCREATEROLE IN ROLE cash_app;

-- 3) Conceder leitura mínima em auth.sessions e propriedade dos schemas da aplicação ao migrador
GRANT USAGE ON SCHEMA auth TO cash_migrator;
GRANT SELECT ON auth.sessions TO cash_migrator;
GRANT CREATE ON DATABASE postgres TO cash_migrator;
```

### Aplicar o script idempotente automaticamente na CI/CD (recomendado)

Os workflows `.github/workflows/cd-homologacao.yml` (Environment `homologacao`) e `.github/workflows/validar-release.yml` (Environment `producao`, após aprovação humana) executam automaticamente `backend/migrations/cash-idempotente.sql` antes da publicação sempre que o secret **`CASH_MIGRATOR_DB`** estiver configurado no respectivo Environment do GitHub:

```text
postgresql://cash_migrator.<PROJECT_REF>:<SENHA_MIGRADOR>@aws-2-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require
```

*(Usar sempre o **Session Pooler** na porta `5432`, pois os runners do GitHub Actions operam sobre IPv4.)*

### Aplicar o script idempotente manualmente (fallback)

```sh
# Use sempre a conexão Session Pooler (IPv4) ou direta com TLS obrigatório:
psql "postgresql://cash_migrator.<PROJECT_REF>:<SENHA>@aws-2-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require" \
  -v ON_ERROR_STOP=1 \
  -f backend/migrations/cash-idempotente.sql
```

- O script é **idempotente** (`IF NOT EXISTS` + `__EFMigrationsHistory` + blocos `START TRANSACTION ... COMMIT` por migration): pode ser reaplicado com segurança em banco vazio ou já atualizado.
- **Ordem obrigatória de deploy:** (1) aplicar `cash-idempotente.sql` por expansão compatível → (2) promover nova imagem Docker `Cash.Api` → (3) promover frontend se necessário.

---

## 4. Como funciona a CI/CD do backend e publicação por digest

### CI automática (já ativa em `.github/workflows/ci.yml`)

Em toda PR para `develop`, `master` ou `release/v*`, o job **`validar-backend`** executa automaticamente:
1. `dotnet restore Cash.slnx`
2. `dotnet format Cash.slnx --verify-no-changes --no-restore`
3. `dotnet build Cash.slnx -c Release --no-restore` (`TreatWarningsAsErrors=true`, `AnalysisLevel=latest-recommended`)
4. Três suítes obrigatórias com conferência de descoberta de testes (`.trx`): `Cash.UnitTests`, `Cash.ArchitectureTests` e `Cash.IntegrationTests` contra PostgreSQL 18 Alpine real
5. `docker build` de `backend/` validando `UID > 0` e ausência de `*Tests.dll` em `/app`.

O job consolidador **`Validação da aplicação`** bloqueia o merge se `validar-build` (frontend) ou `validar-backend` (backend) falhar.

### Publicar imagem imutável por digest no Northflank

1. **Build e push da imagem marcada pelo SHA do commit aprovado** (ex.: GHCR `ghcr.io/maicongaldino/csharp-cash-api`):
   ```sh
   SHA=$(git rev-parse HEAD)
   docker build -t ghcr.io/maicongaldino/csharp-cash-api:$SHA backend
   docker push ghcr.io/maicongaldino/csharp-cash-api:$SHA
   DIGEST=$(docker inspect --format='{{index .RepoDigests 0}}' ghcr.io/maicongaldino/csharp-cash-api:$SHA)
   echo "Promover sempre por digest imutável: $DIGEST"
   ```
2. **Configurar o serviço `Cash.Api` no Northflank (homologação):**
   - **Imagem:** usar o `$DIGEST` (`ghcr.io/maicongaldino/csharp-cash-api@sha256:...`), nunca tag mutável `:latest`.
   - **Porta interna:** `8080` (`ASPNETCORE_URLS=http://+:8080`).
   - **Health checks (readiness + liveness):** `GET /health` esperando `200 OK`.
   - **Volume persistente:** montar um volume durável em `/var/cash/keys` para Data Protection.
   - **Variáveis de ambiente / segredos:**
     - `ASPNETCORE_ENVIRONMENT=Production` (ou `Homologacao`, isolando o nome da aplicação de Data Protection)
     - `ConnectionStrings__Cash=Host=aws-2-us-east-1.pooler.supabase.com;Port=5432;Database=postgres;Username=cash_api_runtime.<PROJETO>;Password=<SENHA>;SSL Mode=Require;Maximum Pool Size=8;Timeout=15` *(no plano gratuito Supabase, o host direto `db.*.supabase.co` é IPv6-only; para conectividade IPv4 a partir do Northflank, usar o **Session Pooler** na porta `5432` com `Username=cash_api_runtime.<project_ref>`)*
     - `Auth__Issuer=https://<PROJETO_HOMOLOGACAO>.supabase.co/auth/v1`
     - `Auth__PublicKey=<SUPABASE_PUBLISHABLE_KEY>`
     - `Auth__AdminKey=<SUPABASE_SECRET_KEY>` *(necessária para o fluxo de exclusão definitiva de conta — `CASH-0124`: consulta do e-mail do titular e `DELETE /auth/v1/admin/users/{id}` após confirmação de código OTP no e-mail; manter também o template **Magic Link** no Supabase Auth com `{{ .Token }}`)*
     - `Auth__OrigemWeb=https://csharp-cash-homologacao.<SUBDOMINIO>.workers.dev`
     - `Auth__Proxy=<SEGREDO_PROXY_64_HEX>` (e `Auth__ProxyAnterior` somente durante rotação)
     - `Chaves__Certificado=/run/secrets/dp.crt` e `Chaves__Privada=/run/secrets/dp.key` (e `*Anterior` durante rotação). **Opcional:** `Chaves__Pasta` — quando omitida, as chaves XML cifradas pelo certificado X.509 são persistidas automaticamente em `privado.chaves_protecao_dados` no PostgreSQL (container 100% stateless e sem custo de volume em PaaS).
     - `Outbox__Ativa=true`
   - **Terminação TLS:** o `EntradaMiddleware.cs` já reconhece `X-Forwarded-Proto: https` (`ForwardLimit = 1`) emitido pelo ingress TLS do PaaS, permitindo que `IAntiforgery` (`CookieSecurePolicy.Always`) emita `XSRF-TOKEN` seguro sem expor `X-Forwarded-Host` ou `X-Forwarded-For`.
3. **Rollback sem rebuild:** basta apontar o serviço Northflank para o `@sha256:...` da imagem anterior homologada (migrations por expansão mantêm compatibilidade).

---

## 5. Conectar o proxy Cloudflare de homologação

Com a API respondendo `200 OK` em `GET https://<URL_NORTHFLANK>/health`, configure os segredos/variáveis do Worker `csharp-cash-homologacao` (definido em `frontend/tools/publicacao/wrangler/wrangler.jsonc`) **sem recompilar o bundle**:

```sh
cd frontend/tools/publicacao/wrangler
# Origem fixa da API no Northflank (HTTPS puro, sem caminho)
./node_modules/.bin/wrangler secret put CASH_API_ORIGEM --config wrangler.jsonc
# Mesmo segredo configurado em Auth__Proxy no Northflank (>= 32 chars)
./node_modules/.bin/wrangler secret put CASH_PROXY_SEGREDO --config wrangler.jsonc
```

### Teste rápido pós-conexão (homologação)

1. `curl -i https://csharp-cash-homologacao.<subdominio>.workers.dev/auth/csrf` → deve devolver `204 No Content`, `Cache-Control: no-store` e cookie `XSRF-TOKEN`.
2. Acesso direto ao Northflank com cookie sem `X-Cash-Proxy` → deve devolver `401 Unauthorized`.
3. Acesso direto ao Northflank com JWT Bearer válido → deve continuar funcional (`200 OK`).
4. Abrir dois navegadores em homologação com conta sintética, registrar um cartão/despesa e confirmar convergência automática em tempo real via `/hub/avisos` (`WSS`).

---

## 6. Backup externo cifrado e restauração (Opção A aprovada na ADR-0009)

- **Exportação periódica:** executar `CopiaDeSegurancaService.ExportarAsync` com chaves independentes (`chaveCifragem` AES-256 e `chaveAutenticacao` HMAC-SHA256) armazenadas fora do Supabase e fora do volume de Data Protection; enviar o arquivo cifrado para bucket versionado/imutável independente (retenção mínima: 7 diárias + 4 semanais).
- **Restauração em incidente:**
  1. Suspender escritas da API e pausar o `OutboxAvisosWorker`.
  2. Preservar o banco degradado para análise.
  3. Em um banco alvo isolado, aplicar `backend/migrations/cash-idempotente.sql` com `cash_migrator`.
  4. Executar `RestaurarCompletoAsync` (desastre total) ou `RestaurarContaIndividualAsync` (corrupção de uma conta sem afetar as demais). A operação rotaciona `geracao`, revoga sessões restauradas e neutraliza outbox pré-incidente automaticamente.
  5. Auditar totais, RLS com duas contas e recibos antes de reabrir o tráfego exigindo nova autenticação.
