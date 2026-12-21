# Padrões C# e .NET

Diretrizes permanentes para a solução `backend/Cash.slnx` (.NET 10, Clean Architecture e Minimal APIs conforme [ADR-0006](../decisoes/ADR-0006.md) e [ADR-0010](../decisoes/ADR-0010.md)).

## Organização e namespaces

- Organizar arquivos por funcionalidade e responsabilidade, mantendo correspondência direta entre pasta e namespace com declarações file-scoped (`namespace Cash.Application.Cartoes;`).
- Manter um tipo principal por arquivo. Separar comandos, DTOs, interfaces, casos de uso, filtros, middleware e exceções em arquivos próprios quando tiverem responsabilidade distinta.
- Evitar classes parciais para distribuir código heterogêneo e evitar arquivos genéricos acumulando operações de domínios diferentes.
- `Cash.Domain` e `Cash.Application` permanecem sem `PackageReference` e livres de ASP.NET Core, EF Core, Npgsql e SignalR. Contratos compartilhados entre features da camada de aplicação ficam em `Cash.Application.Contratos.*` para preservar a proibição de referências laterais fiscalizada por `Cash.ArchitectureTests`.
- `Cash.Api` restringe referências à `Cash.Infrastructure` e `Npgsql` à raiz de composição (`Program.cs`). `Program.cs` permanece curto, delegando configuração de logs, proteção de dados, autenticação, casos de uso, tempo real, middleware e mapeamento de endpoints a módulos focados.
- Preservar migrations históricas em `Cash.Infrastructure/Migrations/` sem alterar SQL ou identificadores já aplicados.

## Endpoints e contratos HTTP

- Agrupar Minimal APIs por funcionalidade em `Cash.Api/Endpoints` usando `MapGroup`, mantendo mapeamento de rotas separado de validação/filtros (`IEndpointFilter`), extração de contexto e execução de casos de uso.
- Não colocar lógica de negócio ou lambdas extensas no mapeamento de rotas.
- Preservar tags OpenAPI, nomes de schemas, campos serializados, status HTTP, `ProblemDetails` e formato de `ETag` na mesma versão da API.

## Legibilidade e documentação XML

- Usar português natural para conceitos de negócio e inglês apenas para termos técnicos consolidados (`Endpoint`, `Handler`, `Middleware`, `Fixture`, `Stub`, `WebSocket`, `OpenApi`, `CancellationToken`), conforme [nomenclatura](nomenclatura.md).
- Preferir nomes descritivos sem abreviações opacas (`contexto`, `conexao`, `comando`, `leitor`, `cancellationToken`).
- Manter métodos pequenos e coesos; decompor validações compostas, consultas SQL longas e fluxos transacionais em métodos privados bem nomeados.
- Formatar consultas SQL multilinha de forma legível, com cláusulas e parâmetros claros.
- Escrever comentários XML (`<summary>`, `<param>`, `<returns>`, `<exception>`) objetivos em português para tipos públicos/internos relevantes, contratos e decisões técnicas não óbvias (como travas `FOR UPDATE`/`FOR SHARE`, RLS transacional e consumo antecipado de refresh token). Evitar comentários redundantes que apenas repitam a assinatura.

## Testes

- Organizar suítes por área funcional e usar `Arrange / Act / Assert` com nomes que expressem cenário e resultado esperado.
- Evitar métodos de teste gigantes exercitando múltiplos cenários desconexos; compartilhar preparação de banco descartável via `ICollectionFixture` (`BancoDeTestesFixture`) e utilitários dedicados (`ContextoHttpDeTeste`, `ContratoOpenApiHelper`).
- Garantir independência entre testes com identidades exclusivas por cenário, sem reduzir cobertura nem flexibilizar asserções.

## Qualidade automatizada

- Regras de formatação e estilo C# ficam em `backend/.editorconfig` (4 espaços, LF, chaves Allman para blocos, `braces` obrigatórios, `System.*` primeiro), compartilhado igualmente pelo build Docker (`backend/Dockerfile`).
- `backend/Directory.Build.props` mantém `Nullable=enable`, `TreatWarningsAsErrors=true`, `AnalysisLevel=latest-recommended` e `EnforceCodeStyleInBuild=true`.
- Migrations históricas permanecem marcadas como `generated_code = true` em `backend/.editorconfig` para evitar alterações retroativas.
- Validar localmente antes de integrar: `dotnet format Cash.slnx --verify-no-changes`, `dotnet build Cash.slnx -c Release` e as três suítes (`Cash.UnitTests`, `Cash.ArchitectureTests` e `Cash.IntegrationTests` com PostgreSQL 18 Alpine descartável).
