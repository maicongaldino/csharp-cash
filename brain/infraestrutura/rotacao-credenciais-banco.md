# Guia operacional: Rotação de credenciais de banco e segredos hospedados

Guia rota a rota para redefinir e salvar com segurança as credenciais de banco de dados e chaves administrativas do **C#ASH** nos ambientes hospedados (**Homologação** e **Produção**).

> **Regra de segurança:** nunca grave senhas reais, connection strings com senha ou chaves `sb_secret_` / `service_role` em arquivos do repositório, commits, PRs, chats ou logs. Tanto o **Supabase** quanto o **GitHub Environments** ocultam segredos após salvos — sempre copie a nova senha para o seu gerenciador de senhas no momento em que a gerar.

---

## Mapa de ambientes e credenciais

| Recurso | Homologação | Produção |
| :--- | :--- | :--- |
| **Projeto Supabase** | `csharp-cash-homologacao` (`tgallfahlwhrorlsocsh`) | `csharp-cash-producao` (`fvtdetqgzutdfkkdjtic`) |
| **Session Pooler (IPv4)** | `aws-2-us-east-1.pooler.supabase.com:5432` | `aws-2-us-east-1.pooler.supabase.com:5432` |
| **GitHub Environment** | `homologacao` | `producao` |
| **Serviço Northflank** | `cash-api-homologacao` | `cash-api-producao` |
| **URL pública (Worker)** | `https://csharp-cash-homologacao.baseweb.workers.dev` | Produção configurada |

### Por que existem duas roles diferentes?

- **`postgres` (usada em `CASH_MIGRATOR_DB` no GitHub):** possui permissão de DDL (`CREATE`, `ALTER`, funções no schema `privado`) para executar `backend/migrations/cash-idempotente.sql` na CD do GitHub Actions. Alterar a senha da role `postgres` **não** derruba nem afeta a API no Northflank.
- **`cash_api_runtime` (usada em `ConnectionStrings__Cash` no Northflank):** role restrita (membro de `cash_app`, sujeita a RLS) usada apenas pela API em execução. Alterar a senha dela exige atualizar `ConnectionStrings__Cash` no Northflank imediatamente.

---

## Rota 1 — Redefinir a senha da role `postgres` e atualizar `CASH_MIGRATOR_DB`

Use esta rota quando quiser salvar uma nova cópia da senha administrativa no seu gerenciador de senhas ou rotacionar a credencial de migrations.

### 1.1. Homologação (`tgallfahlwhrorlsocsh`)

1. **Supabase — Database Settings:**
   - Acesse: `https://supabase.com/dashboard/project/tgallfahlwhrorlsocsh/settings/database`
2. **Redefinir a senha:**
   - Na seção **Database password**, clique em **Reset database password**.
   - Gere ou informe uma senha forte contendo **apenas letras e números** (`A-Z`, `a-z`, `0-9`, 28+ caracteres). Evite símbolos como `@`, `#`, `%`, `?`, `/`, `:` para não precisar fazer URL-encoding na URI.
   - **Salve a nova senha no seu gerenciador de senhas.**
   - Clique em **Reset password** e aguarde a confirmação.
3. **GitHub — Environment `homologacao`:**
   - Acesse: `https://github.com/maicongaldino/csharp-cash/settings/environments`
   - Clique em **`homologacao`**.
   - Na seção **Environment secrets**, localize **`CASH_MIGRATOR_DB`** e clique no ícone de editar (lápis) — ou **Add environment secret** caso não exista.
   - Preencha o valor com a URI do Session Pooler:
     ```text
     postgresql://postgres.tgallfahlwhrorlsocsh:<NOVA_SENHA_HOMOLOG>@aws-2-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require
     ```
   - Clique em **Update secret** (ou **Add secret**).

### 1.2. Produção (`fvtdetqgzutdfkkdjtic`)

1. **Supabase — Database Settings:**
   - Acesse: `https://supabase.com/dashboard/project/fvtdetqgzutdfkkdjtic/settings/database`
2. **Redefinir a senha:**
   - Na seção **Database password**, clique em **Reset database password**.
   - Gere uma senha forte **diferente** da de homologação (apenas letras e números, 28+ caracteres).
   - **Salve a nova senha no seu gerenciador de senhas.**
   - Clique em **Reset password** e aguarde a confirmação.
3. **GitHub — Environment `producao`:**
   - Acesse: `https://github.com/maicongaldino/csharp-cash/settings/environments`
   - Clique em **`producao`**.
   - Em **Environment secrets**, edite **`CASH_MIGRATOR_DB`** e preencha:
     ```text
     postgresql://postgres.fvtdetqgzutdfkkdjtic:<NOVA_SENHA_PROD>@aws-2-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require
     ```
   - Clique em **Update secret**.

### 1.3. Validar `CASH_MIGRATOR_DB` em Homologação

Execute o workflow de homologação na branch `develop`:

```sh
gh workflow run cd-homologacao.yml --ref develop
```

Acompanhe a execução em `https://github.com/maicongaldino/csharp-cash/actions/workflows/cd-homologacao.yml` e confirme que a etapa **`Aplicar migrations idempotentes do banco (homologação)`** concluiu com sucesso.

---

## Rota 2 — Rotacionar a senha da role `cash_api_runtime` (Northflank)

Use esta rota sempre que precisar rotacionar a senha de conexão da API (`ConnectionStrings__Cash`).

### 2.1. Homologação (`tgallfahlwhrorlsocsh` → `cash-api-homologacao`)

1. **Supabase — SQL Editor:**
   - Acesse: `https://supabase.com/dashboard/project/tgallfahlwhrorlsocsh/sql/new`
2. **Alterar a senha da role:**
   - Gere uma senha forte (apenas letras e números, 28+ caracteres) e **salve no seu gerenciador de senhas**.
   - Execute no SQL Editor:
     ```sql
     ALTER ROLE cash_api_runtime WITH PASSWORD '<NOVA_SENHA_RUNTIME_HOMOLOG>';
     ```
3. **Northflank — `cash-api-homologacao`:**
   - Acesse: `https://app.northflank.com`
   - Abra o projeto e clique no serviço **`cash-api-homologacao`**.
   - No menu lateral do serviço, abra **Environment** (variáveis de ambiente / secrets).
   - Localize **`ConnectionStrings__Cash`** e atualize o trecho `Password=...`:
     ```text
     Host=aws-2-us-east-1.pooler.supabase.com;Port=5432;Database=postgres;Username=cash_api_runtime.tgallfahlwhrorlsocsh;Password=<NOVA_SENHA_RUNTIME_HOMOLOG>;SSL Mode=Require;Maximum Pool Size=8;Timeout=15
     ```
   - Salve e aplique o reinício do container (**Save & restart** ou **Update & restart**) para a API passar a usar a nova senha imediatamente.

### 2.2. Produção (`fvtdetqgzutdfkkdjtic` → `cash-api-producao`)

> **Atenção:** em produção, realize a atualização no Northflank logo em seguida ao `ALTER ROLE` para minimizar qualquer falha temporária de autenticação.

1. **Supabase — SQL Editor:**
   - Acesse: `https://supabase.com/dashboard/project/fvtdetqgzutdfkkdjtic/sql/new`
   - Gere uma senha forte diferente e **salve no seu gerenciador de senhas**.
   - Execute:
     ```sql
     ALTER ROLE cash_api_runtime WITH PASSWORD '<NOVA_SENHA_RUNTIME_PROD>';
     ```
2. **Northflank — `cash-api-producao`:**
   - Acesse: `https://app.northflank.com` → serviço **`cash-api-producao`** → **Environment**.
   - Atualize `Password=...` em **`ConnectionStrings__Cash`** com `<NOVA_SENHA_RUNTIME_PROD>`:
     ```text
     Host=aws-2-us-east-1.pooler.supabase.com;Port=5432;Database=postgres;Username=cash_api_runtime.fvtdetqgzutdfkkdjtic;Password=<NOVA_SENHA_RUNTIME_PROD>;SSL Mode=Require;Maximum Pool Size=8;Timeout=15
     ```
   - Salve e reinicie o serviço.

### 2.3. Validar a API após rotacionar `cash_api_runtime`

1. No Northflank, confirme que o serviço está **Running** (`1/1 passing`, readiness probe `HTTP 200`).
2. Para homologação, valide a rota protegida pelo proxy:
   ```sh
   curl -i -X POST https://csharp-cash-homologacao.baseweb.workers.dev/api/sessao/excluir-conta/solicitar
   ```
   Esperado: **`HTTP 401`** (Unauthorized — confirma que o proxy e a API estão respondendo normalmente).

---

## Rota 3 — Atualizar `Auth__AdminKey` (Supabase Secret key → Northflank)

Use esta rota se precisar rotacionar a chave administrativa do Supabase Auth usada pelo backend (por exemplo, para exclusão definitiva de conta).

1. **Supabase — API Keys:**
   - Homologação: `https://supabase.com/dashboard/project/tgallfahlwhrorlsocsh/settings/api-keys`
   - Produção: `https://supabase.com/dashboard/project/fvtdetqgzutdfkkdjtic/settings/api-keys`
   - Copie a **Secret key** (`sb_secret_...`) do projeto correspondente.
2. **Northflank — Environment:**
   - Abra `cash-api-homologacao` (ou `cash-api-producao`) → **Environment**.
   - Atualize a variável secreta **`Auth__AdminKey`** (atenção aos dois underlines `__`).
   - Salve e reinicie o container quando desejar aplicar.

---

## Checklist rápido pós-rotação

- [ ] Nova senha salva no gerenciador de senhas pessoal.
- [ ] Nenhuma senha colada em arquivos do repositório, commits, PRs ou logs.
- [ ] Se rotacionou `postgres`: `CASH_MIGRATOR_DB` atualizado no GitHub Environment correspondente e CD de homologação validada.
- [ ] Se rotacionou `cash_api_runtime`: `ConnectionStrings__Cash` atualizada no Northflank, container reiniciado e health check `HTTP 200` confirmado.
