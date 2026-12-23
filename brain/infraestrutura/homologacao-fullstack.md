# Matriz operacional da arquitetura full-stack

Referência de configuração e operação reversível para homologação integrada e futura promoção da arquitetura full-stack ([ADR-0006](../decisoes/ADR-0006.md), [ADR-0007](../decisoes/ADR-0007.md), [ADR-0010](../decisoes/ADR-0010.md) e [CASH-0104](../tarefas/CASH-0104.md)). **A existência deste guia não autoriza provisionamento, contratação nem publicação em produção.**

## Matriz de ambientes e origens

| Dimensão | Local (dados sintéticos) | Homologação (ativa — validada em 22/12/2026) | Produção (bloqueada) |
| --- | --- | --- | --- |
| Origem Web (Cloudflare) | `http://127.0.0.1:<porta>` | `https://csharp-cash-homologacao.baseweb.workers.dev` | `https://csharp-cash.<subdominio>.workers.dev` (ou domínio próprio aprovado) |
| Destino API (Northflank) | `http://127.0.0.1:<porta>` (`CASH_PROXY_PERMITIR_LOCAL=true`) | `https://p01--cash-api-homologacao--dft9lqp4l4jc.code.run` (`US - Central`, Free) | Origem HTTPS fixa dedicada de produção |
| Provedor Auth (Supabase) | Stub determinístico / projeto local | `csharp-cash-homologacao` (`tgallfahlwhrorlsocsh`, `us-east-1`, Free) | Projeto Supabase exclusivo de produção |
| Pool PostgreSQL (`Cash.Api`) | `MaxPoolSize=5` | `Maximum Pool Size=8` via IPv4 Session Pooler (`5432`) | Ajustar após medição em homologação |
| SMTP (e-mails Auth) | Desativado / local | Candidato portátil: **Resend** (`smtp.resend.com:465`, mesmo padrão de `analu-atelie`); opcional em homologação com *Auto Confirm User* | **Resend** (ou SMTP próprio verificado SPF/DKIM/DMARC) obrigatório antes de abrir produção |
| Probes Northflank | `GET /health` (`200 OK`, `no-store`) | Readiness em `GET /health` (`200 Healthy`) sem executar migrations | Readiness e liveness em `GET /health` com promoção por digest |
| Modo Web publicado | Web autenticada (`servidor-api-teste.mjs`) | Web autenticada (SQLite retirado na PR #95) | v1.1.2 preservada em `master` até aprovação formal |

## Variáveis e segredos por camada (sem rebuild do candidato)

- **Cloudflare Worker (`frontend/tools/publicacao/wrangler/proxy-worker.mjs`):**
  - `CASH_API_ORIGEM`: origem HTTPS pura do serviço `Cash.Api` (sem caminho, credenciais, query ou fragmento).
  - `CASH_PROXY_SEGREDO`: segredo de confiança enviado em `X-Cash-Proxy` (>= 32 caracteres, isolado por ambiente, nunca exposto em resposta ou log).
  - Rotas reservadas (`run_worker_first`): exclusivamente `/auth/*`, `/api/*` e `/hub/*`. Demais caminhos permanecem em `ASSETS` com `_headers` estáticos.
- **API .NET (`backend/src/Cash.Api`):**
  - `ConnectionStrings:Cash`: conexão da role restrita `cash_app` (com TLS obrigatório em ambientes remotos e pool inicial `5–10`). Migrations usam papel `NOSUPERUSER` dedicado fora do startup ([cash-idempotente.sql](../../backend/migrations/cash-idempotente.sql)).
  - `Auth:Issuer`, `Auth:OrigemWeb`, `Auth:Proxy` e `Auth:ProxyAnterior` (opcional durante rotação).
  - `Chaves:Certificado`, `Chaves:Privada` e opcionais `Chaves:CertificadoAnterior` + `Chaves:PrivadaAnterior` durante rotação; persistência padrão das chaves XML cifradas em `privado.chaves_protecao_dados` no PostgreSQL (container stateless sem volume em disco; `Chaves:Pasta` permanece opcional para overrides em disco).
  - `Outbox:Ativa=true` para executar HTTP, SignalR (`/hub/avisos`, somente `WebSockets`) e `OutboxAvisosWorker` no mesmo processo sem privilégios (`UID 1654`).

## Rotação sem downtime

### 1. Prova de confiança do proxy (`X-Cash-Proxy`)

1. Gerar novo segredo aleatório (>= 32 bytes hex/base64url).
2. No Northflank (`Cash.Api`), mover o valor vigente para `Auth:ProxyAnterior` e definir o novo valor em `Auth:Proxy`. Confirmar rollout saudável (`/health`).
3. No Cloudflare Worker, atualizar `CASH_PROXY_SEGREDO` com o novo valor.
4. Após confirmar zero erros `401` nas rotas `/auth/*` e `/api/*`, remover `Auth:ProxyAnterior` do Northflank.

### 2. Certificado X.509 de ASP.NET Core Data Protection

1. Provisionar o novo par PEM (`CertB` / `KeyB`) no armazenamento de segredos do ambiente, mantendo `CertA` / `KeyA` disponíveis.
2. Configurar `Chaves:Certificado`/`Chaves:Privada` com `CertB`/`KeyB` e `Chaves:CertificadoAnterior`/`Chaves:PrivadaAnterior` com `CertA`/`KeyA`, preservando o mesmo volume `Chaves:Pasta`.
3. Novas chaves passam a ser cifradas por `CertB` enquanto chaves e sessões anteriores continuam legíveis por `CertA`.
4. Após expiração da janela máxima das sessões antigas (ou revogação controlada), remover `Chaves:CertificadoAnterior` e `Chaves:PrivadaAnterior`.

## Promoção por digest e retorno seguro

- Publicar imagem `Cash.Api` imutável referenciada por digest (`sha256:...`), sem rebuild entre homologação e produção e sem projetos `*Tests.dll`.
- Aplicar migrations por expansão compatível antes da nova imagem da API; nunca executar downgrade destrutivo de colunas consumidas por clientes ativos.
- Em incidente, reverter para o digest anterior da imagem e o candidato Web homologado correspondente sem recompilar, mantendo o gate de produção independente da homologação técnica.
