using Cash.Application.Cartoes.UseCases.Salvar;
using Cash.Application.GastosFixos.UseCases.Pagar;
using Cash.Application.GastosFixos.UseCases.Salvar;
using Cash.Application.Planejamento.UseCases.Salvar;
using Cash.Application.Transacoes.UseCases.Registrar;

namespace Cash.Api.Configurations;

/// <summary>
/// Registra os handlers dos casos de uso financeiros da camada de aplicação no contêiner de injeção de dependências.
/// </summary>
internal static class AplicacaoConfiguration
{
    /// <summary>Registra os handlers financeiros da versão v1 por escopo de requisição.</summary>
    internal static void RegistrarCasosDeUso(this WebApplicationBuilder builder)
    {
        builder.Services.AddScoped<SalvarCartaoHandler>();
        builder.Services.AddScoped<SalvarFixoHandler>();
        builder.Services.AddScoped<SalvarPlanoHandler>();
        builder.Services.AddScoped<RegistrarTransacaoHandler>();
        builder.Services.AddScoped<RegistrarPagamentoHandler>();
    }
}
