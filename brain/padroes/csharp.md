# Padrões C# e .NET

Diretrizes permanentes para a solução `backend/Cash.slnx` (.NET 10, Clean Architecture e Minimal APIs conforme [ADR-0006](../decisoes/ADR-0006.md) e [ADR-0010](../decisoes/ADR-0010.md)).

## Organização e namespaces

- Organizar arquivos por camada, funcionalidade e responsabilidade, mantendo correspondência direta entre pasta e namespace com declarações file-scoped (`namespace Cash.Application.Cartoes.UseCases.Salvar;`) e convenção binária clara (**pastas técnicas/estruturais sempre em inglês; pastas de domínio/negócio em português**):
  - **`Cash.Domain`**: `Entities/`, `ValueObjects/`, `Rules/` e `Exceptions/` (código 100% puro, sem pacotes externos).
  - **`Cash.Application`**: features com `UseCases/<Operacao>/` (`*Handler` e comandos) e contratos de repositório na feature (`I*Repository`), consultas em `Consultas/` e contratos compartilhados em `Contracts/` (`Autenticacao`, `Exceptions`, `Lancamentos`, `Operacoes`, `TempoReal`) para preservar a proibição de referências laterais fiscalizada por `Cash.ArchitectureTests`. Sem MediatR, AutoMapper ou abstrações vazias (`ICommand`/`IHandler`).
  - **`Cash.Infrastructure`**: `Data/` (`ConfirmacaoFinanceira`, `TransacaoDoUsuario`, `RevisaoDaConta`, `EscritaVersionada`), `Repositories/`, `Services/`, `Workers/`, `Configurations/` e `Migrations/` (históricas intactas, com `Banco.cs` preservado em `Cash.Infrastructure`).
  - **`Cash.Api`**: `Program.cs` enxuto como única raiz de composição que referencia `Cash.Infrastructure`; rotas em `Endpoints/` + `Endpoints/Contracts/`, `Filters/`, `Middleware/`, `Authentication/`, `Configurations/` e `Hubs/`.
  - **`Cash.IntegrationTests`**: `TestHelpers/` (`BancoDeTestesFixture`, `ColecaoPostgres`, `ContextoHttpDeTeste`, `ContratoOpenApiHelper`) e suítes separadas por área (`Autenticacao/`, `Financeiro/`, `Persistencia/`, `TempoReal/`).
- Manter um tipo principal por arquivo e evitar classes parciais para distribuir código heterogêneo.
- Preservar migrations históricas em `Cash.Infrastructure/Migrations/` sem alterar SQL ou identificadores já aplicados.

## Endpoints e contratos HTTP

- Agrupar Minimal APIs por funcionalidade em `Cash.Api/Endpoints` usando `MapGroup`, mantendo mapeamento de rotas separado de validação/filtros (`IEndpointFilter`), extração de contexto e execução de handlers.
- Não colocar lógica de negócio ou lambdas extensas no mapeamento de rotas.
- Preservar tags OpenAPI, nomes de schemas, campos serializados, status HTTP, `ProblemDetails` e formato de `ETag` na mesma versão da API.

## Legibilidade, nomenclatura e documentação XML

- Usar português natural para conceitos de negócio e inglês para termos técnicos consolidados (`Handler`, `Repository`, `Service`, `Worker`, `Provider`, `Protector`, `Registry`, `Filter`, `Middleware`, `Configuration`, `Exception`, `Endpoint`, `Hub`, `Fixture`, `Stub`, `CancellationToken`), conforme [nomenclatura](nomenclatura.md).
- Preferir nomes descritivos sem abreviações opacas (`contexto`, `conexao`, `comando`, `leitor`, `cancellationToken`).
- Manter métodos pequenos e coesos; decompor validações compostas, consultas SQL longas e fluxos transacionais em métodos privados bem nomeados.
- Formatar consultas SQL multilinha de forma legível, com cláusulas e parâmetros claros.
- Escrever comentários XML (`<summary>`, `<param>`, `<returns>`, `<exception>`) objetivos em português para tipos públicos/internos relevantes, contratos e decisões técnicas não óbvias (como travas `FOR UPDATE`/`FOR SHARE`, RLS transacional e consumo antecipado de refresh token). Evitar comentários redundantes.

## Testes

- Organizar suítes por área funcional e usar `Arrange / Act / Assert` com nomes que expressem cenário e resultado esperado.
- Evitar métodos de teste gigantes exercitando múltiplos cenários desconexos; compartilhar preparação de banco descartável via `ICollectionFixture` (`BancoDeTestesFixture`) e auxiliares em `TestHelpers/`.
- Garantir independência entre testes com identidades exclusivas por cenário, sem reduzir cobertura nem flexibilizar asserções.

## Qualidade automatizada

- Regras de formatação e estilo C# ficam em `backend/.editorconfig` (4 espaços, LF, chaves Allman para blocos, `braces` obrigatórios, `System.*` primeiro), compartilhado igualmente pelo build Docker (`backend/Dockerfile`).
- `backend/Directory.Build.props` mantém `Nullable=enable`, `TreatWarningsAsErrors=true`, `AnalysisLevel=latest-recommended` e `EnforceCodeStyleInBuild=true`.
- Migrations históricas permanecem marcadas como `generated_code = true` em `backend/.editorconfig` para evitar alterações retroativas.
- Validar localmente antes de integrar: `dotnet format Cash.slnx --verify-no-changes`, `dotnet build Cash.slnx -c Release` e as três suítes (`Cash.UnitTests`, `Cash.ArchitectureTests` e `Cash.IntegrationTests` com PostgreSQL 18 Alpine descartável).
