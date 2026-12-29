# C#ASH

**Controle financeiro pessoal na Web.** Acompanhe quanto já gastou, o que ainda vence no mês, como estão seus cartões e quanto pode reservar para suas metas — com sincronização em tempo real entre dispositivos, login com Google, simuladores gratuitos e modo de privacidade para compartilhamento de tela.

[**Abrir o C#ASH**](https://csharpcash.com.br/) · [**Simuladores gratuitos**](https://csharpcash.com.br/simuladores) · [Versão estável](https://github.com/maicongaldino/csharp-cash/releases/latest) · [Histórico de mudanças](CHANGELOG.md) · [Homologação](https://csharp-cash-homologacao.baseweb.workers.dev/)

> **Ambiente de homologação:** use apenas dados fictícios no endereço público de homologação.

---

## Funcionalidades e como usar

Entre com **Google (OAuth 2.0 / PKCE)** ou crie uma conta com e-mail e senha (com cadastro, recuperação de senha e exclusão definitiva de conta protegidos por código OTP por e-mail). No celular (iPhone via Safari e Android via Chrome) ou desktop, o C#ASH pode ser instalado como **PWA com experiência mobile nativa** — ícones PNG oficiais, atalhos na tela inicial (`Novo gasto rápido`, `Extrato` e `Carteira`), barra inferior estilo app bancário (5 abas + rolagem ao topo), guia assistido de instalação e detecção ativa de novas versões (**Atualizar agora**). **É preciso estar online para consultar dados atualizados e salvar alterações.**

| Área              | O que você pode fazer                                                                                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**     | Conferir o hero financeiro com resumo rápido do período (despesas, receitas, saldo e fixos), recentes e insights lado a lado no desktop, indicadores de comprometimento da renda e gráficos de evolução, categorias, tendências e intensidade — todos com alternativa acessível em tabela. |
| **Transações**    | Registrar receitas e despesas, aplicar filtros combinados e busca rápida, alternar entre lista, gráficos ou modo combinado em 2 colunas, acompanhar o saldo líquido do recorte e exportar a seleção em CSV.                                                                            |
| **Gastos fixos**  | Cadastrar despesas recorrentes, acompanhar o progresso mensal (previsto, pago e pendente), registrar pagamentos e preservar o histórico de condições (distinguindo competência da data de pagamento).                                                                                  |
| **Carteira**      | Visualizar seus cartões em vitrine dedicada lado a lado com a atividade do cartão selecionado, acompanhar gastos por recorte e arquivar cartões mantendo os vínculos históricos.                                                                                                       |
| **Planejamento**  | Definir renda mensal e metas de economia nomeadas, acompanhar projeções de aportes e usar o **Simulador de objetivo** com cenários personalizados sem alterar o plano salvo.                                                                                                           |
| **Simuladores**   | Experimentar gratuitamente (sem cadastro, 100% no navegador) os simuladores públicos de **Objetivo financeiro**, **Orçamento mensal** e **Parcelamento vs. à vista** em [`/simuladores`](https://csharpcash.com.br/simuladores).                                                       |
| **Configurações** | Personalizar **nome/apelido** e **foto de perfil** (importada do Google ou enviada do dispositivo com recorte/compressão `128×128 WebP`), alternar os temas **Obsidian Violet** (escuro) e **Obsidian Mist** (claro), ativar privacidade visual, controlar animações e notificações, encerrar sessões ou excluir a conta. |

### Modo de privacidade

Antes de compartilhar a tela ou usar o aplicativo em público, ative **Ocultar valores financeiros** no Dashboard, no menu da conta ou em **Configurações → Aparência**:

- Todos os valores monetários são substituídos visualmente por **`R$ •••••`**, preservando a estrutura dos cards, tabelas, datas, categorias e descrições.
- Gráficos mantêm proporções relativas sem expor valores reais nos eixos, tooltips ou tabelas alternativas; campos monetários ficam somente leitura enquanto o modo está ativo.
- Leitores de tela recebem **`Valor oculto`** sem exposição do valor real no texto ou em rótulos acessíveis.
- Em dispositivos compartilhados, utilize **Sair deste dispositivo** ao finalizar (ou **Sair de todos os dispositivos** para revogar todas as sessões ativas).

---

## Capturas da versão estável

As capturas usam exclusivamente dados fictícios e são geradas a partir do mesmo candidato homologado da última release publicada.

![Dashboard desktop em tema escuro, com despesas do período e transações recentes](https://github.com/maicongaldino/csharp-cash/releases/latest/download/dashboard-1440-escuro.png)

| Transações no desktop                                                                                                                                        | Dashboard mobile em tema claro                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Histórico de transações com filtros e valores fictícios](https://github.com/maicongaldino/csharp-cash/releases/latest/download/transacoes-1440-escuro.png) | ![Dashboard mobile com resumo financeiro e navegação inferior](https://github.com/maicongaldino/csharp-cash/releases/latest/download/dashboard-390-claro.png) |

---

## Onde ficam os dados e segurança

- **Persistência no servidor:** os registros financeiros confirmados e o perfil da conta (nome/apelido e foto de perfil) são armazenados no **PostgreSQL** (Supabase), isolados por conta via **Row-Level Security (RLS)** e persistidos sempre em **centavos inteiros** (eliminando imprecisões de ponto flutuante).
- **Autenticação BFF e proteção contra abuso:** a autenticação utiliza **Supabase Auth** com suporte a **Login com Google (OAuth 2.0 / OIDC no domínio próprio `csharpcash.com.br` + PKCE + `nonce` via `id_token`)**, sessão Web gerenciada pelo backend por cookie seguro (`__Host-cash-session`, `HttpOnly`), proteção contra CSRF (`XSRF-TOKEN`), **CAPTCHA adaptativo com Cloudflare Turnstile** (sem fricção na 1ª tentativa, exigido após falhas consecutivas com validação server-side `siteverify`) e chaves de Data Protection cifradas no PostgreSQL (API stateless).
- **Foto de perfil com privacidade (LGPD):** importada automaticamente do Google (allowlist estrita `https://*.googleusercontent.com`) ou enviada por qualquer conta com recorte quadrado `128×128 WebP` no navegador (removendo metadados EXIF/GPS), validação server-side por *magic bytes* (máx. 32 KB) e remoção sob demanda ou na exclusão definitiva da conta.
- **Zero banco financeiro no navegador:** o navegador mantém os dados financeiros da sessão **apenas em memória**. O cache da PWA armazena somente os arquivos estáticos da aplicação.
- **Sincronização em tempo real:** ao entrar com a mesma conta em outra aba ou dispositivo, as alterações são propagadas em tempo real via **SignalR** (`/hub/*`) apoiado por padrão **Outbox**.

---

## Arquitetura

```mermaid
flowchart LR
    UI["Angular 22 · PWA"] -->|HTTPS| Worker["Cloudflare Worker"]
    Worker --> Assets["Arquivos estáticos"]
    Worker -->|"/auth/*, /api/*, /hub/*"| API["ASP.NET Core 10 · Northflank"]
    API --> Auth["Supabase Auth"]
    API --> DB[("PostgreSQL · Supabase")]
```

### Estrutura do repositório

- [`frontend/`](frontend/) — Aplicação **Angular 22** (standalone components, Signals, TypeScript 6), **Tailwind CSS 4** + CSS moderno (**Obsidian Violet** e **Obsidian Mist**), **ApexCharts** e **Angular Service Worker (PWA)**, organizada por features (`autenticacao`, `dashboard`, `transacoes`, `fixos`, `carteira`, `planejamento`, `simuladores`, `configuracoes`).
- [`frontend/tools/publicacao/wrangler/`](frontend/tools/publicacao/wrangler/) — **Cloudflare Worker** (`proxy-worker.mjs`) que serve os arquivos estáticos da SPA e atua como proxy reverso autenticado (`X-Cash-Proxy`) para `/auth/*`, `/api/*` e `/hub/*`, aplicando cabeçalhos de segurança (`Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`) e bloqueando origens ou caminhos inválidos.
- [`backend/`](backend/) — Solução **`.NET 10`** (`Cash.slnx`) dividida em `Cash.Domain`, `Cash.Application`, `Cash.Infrastructure` e `Cash.Api`, com Minimal APIs, **Entity Framework Core + Npgsql**, **SignalR**, Outbox, `Nullable`, `EnforceCodeStyleInBuild` e `TreatWarningsAsErrors`. As migrations nunca rodam no startup da API e são versionadas em [`backend/migrations/cash-idempotente.sql`](backend/migrations/cash-idempotente.sql).
- [`backend/tests/`](backend/tests/) — Suítes `Cash.UnitTests`, `Cash.ArchitectureTests` e `Cash.IntegrationTests` (esta última executada contra PostgreSQL 18 real).
- [`tests/`](tests/) e [`tools/`](tools/) — Validações de regras de Git, Project Brain, contratos financeiros compartilhados, integridade de candidatos, recibos de homologação e automação de release.
- [`brain/`](brain/INDEX.md) — **Project Brain** com ADRs, requisitos, tarefas, critérios de aceite e guias operacionais.

---

## Desenvolvimento local

### Requisitos

| Componente              | Versão / detalhe                                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Node.js e npm**       | Node.js **24.22.2** e npm **11.19.1** (referência da CI; suporte a `--strict-allow-scripts` e `allowScripts`)          |
| **.NET SDK**            | **.NET 10** (`10.0.401`, conforme [`backend/global.json`](backend/global.json))                                        |
| **Navegador (E2E/Axe)** | **Playwright** (Chromium + WebKit para Desktop, Android e Safari iOS) instalado via `npx playwright install`           |
| **Docker (opcional)**   | Necessário para executar `Cash.IntegrationTests` com PostgreSQL 18 Alpine descartável e validar a imagem Docker da API |

### Frontend

Na raiz do repositório, instale as dependências pelo lockfile e inicie o servidor de desenvolvimento:

```sh
git clone https://github.com/maicongaldino/csharp-cash.git
cd csharp-cash
npm --prefix frontend ci --strict-peer-deps --strict-allow-scripts
npm --prefix frontend start
```

Abra [http://localhost:4300/](http://localhost:4300/). O comando `start` sobe apenas a interface Angular. Para validar qualidade, build de produção e jornadas E2E completas com **Playwright** (Desktop Chrome, Mobile Android e Mobile Safari/WebKit, incluindo autenticação, SignalR entre contextos isolados, simuladores, PWA e acessibilidade WCAG 2.2 AA com `@axe-core/playwright`):

```sh
npm --prefix frontend run typecheck
npm --prefix frontend run format:check
npm --prefix frontend run lint
npm --prefix frontend run test:unit
npm --prefix frontend run build -- --configuration production
npm --prefix frontend run test:e2e
npm --prefix frontend run demo:capturas -- --sem-capturas --axe
```

### Backend

A partir da raiz do repositório, restaure, verifique a formatação, compile em `Release` e execute as suítes unitária e de arquitetura:

```sh
cd backend
dotnet restore Cash.slnx
dotnet format Cash.slnx --verify-no-changes --no-restore
dotnet build Cash.slnx -c Release --no-restore
dotnet test tests/Cash.UnitTests -c Release --no-build
dotnet test tests/Cash.ArchitectureTests -c Release --no-build
```

Para rodar `Cash.IntegrationTests` contra um PostgreSQL 18 Alpine descartável via Docker, validar a imagem Docker sem privilégios de root ou gerar/aplicar migrations EF Core, siga o [guia operacional do backend e migrations](brain/infraestrutura/operacao-backend-e-migrations.md).

### Regras do repositório e Project Brain

Para validar a integridade da documentação do Brain, regras de Git e suítes transversais de infraestrutura:

```sh
node tools/brain/validate.mjs
node --test tests/git-rules.test.mjs tests/brain.test.mjs
node tools/testes/executar-infraestrutura.mjs
```

A lista completa de gates executados pela CI está documentada em [testes locais](brain/infraestrutura/desenvolvimento-local/testes.md).

---

## Qualidade, CI/CD e entrega

Em toda pull request para `develop`, `master` ou `release/v*`, o GitHub Actions executa o pipeline de validação completa:

- **Frontend e infraestrutura (`validar-build`):** validação de versão, auditoria de dependências, Project Brain, regras de Git, cobertura unitária, contratos financeiros, tipagem TypeScript, Prettier, ESLint, inventário de código, build de produção, política de cache Cloudflare, validação da PWA com manifesto SHA-256, testes E2E com **Playwright** (Desktop Chrome, Mobile Android e Mobile Safari WebKit) e auditoria de acessibilidade Axe.
- **Backend (`validar-backend`):** `dotnet format --verify-no-changes`, build `Release` com warnings como erro, `Cash.UnitTests`, `Cash.ArchitectureTests`, `Cash.IntegrationTests` em PostgreSQL 18 real e verificação do container Docker (UID não-root e ausência de assemblies de teste).

### Fluxo de publicação

O projeto segue um Gitflow simplificado com `develop` e `master` permanentes:

1. PRs de trabalho entram em `develop` (via squash merge após revisão e CI verde) e atualizam automaticamente a [homologação](https://csharp-cash-homologacao.baseweb.workers.dev/).
2. Cada release é preparada em uma branch temporária `release/vX.Y.Z`, que gera e homologa o candidato Web, o recibo criptográfico de homologação e a galeria de capturas fictícias.
3. Na promoção para `master`, a CI verifica igualdade da árvore e integridade dos artefatos homologados; após aprovação humana no Environment de produção, o CD publica **os mesmos arquivos verificados** e cria a GitHub Release com a galeria.
4. Uma PR de sincronização pós-release mantém `develop` alinhada à versão publicada.

---

## Documentação e projeto

- [Project Brain](brain/INDEX.md) — índice de arquitetura, decisões (ADRs), tarefas e padrões
- [Guia do backend e migrations](brain/infraestrutura/operacao-backend-e-migrations.md) — execução local, Docker, migrations idempotentes e Northflank
- [Testes locais](brain/infraestrutura/desenvolvimento-local/testes.md) — todos os comandos de validação da CI
- [Publicação em homologação e produção](brain/infraestrutura/publicacao.md) · [Controles de CI/CD](brain/infraestrutura/ci-cd.md) · [Capturas de release](docs/screenshots/README.md)
- [Changelog](CHANGELOG.md) · [Contribuição](CONTRIBUTING.md) · [Segurança](SECURITY.md) · [Licença MIT](LICENSE)
