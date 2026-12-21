using Cash.Application.Cartoes;
using Cash.Application.GastosFixos;
using Cash.Application.Planejamento;
using Cash.Application.Transacoes;

namespace Cash.Api.Configuracao;

/// <summary>
/// Registra os casos de uso financeiros da camada de aplicação no contêiner de injeção de dependências.
/// </summary>
internal static class ConfiguracaoAplicacao
{
    /// <summary>Registra os handlers financeiros da versão v1 por escopo de requisição.</summary>
    internal static void RegistrarCasosDeUso(this WebApplicationBuilder builder)
    {
        builder.Services.AddScoped<SalvarCartao>();
        builder.Services.AddScoped<SalvarFixo>();
        builder.Services.AddScoped<SalvarPlano>();
        builder.Services.AddScoped<RegistrarTransacao>();
        builder.Services.AddScoped<RegistrarPagamento>();
    }
}
