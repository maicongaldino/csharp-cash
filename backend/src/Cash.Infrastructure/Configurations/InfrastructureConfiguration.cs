using Cash.Application.Cartoes;
using Cash.Application.Consultas;
using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Lancamentos;
using Cash.Application.GastosFixos;
using Cash.Application.Planejamento;
using Cash.Infrastructure.Data;
using Cash.Infrastructure.Repositories;
using Cash.Infrastructure.Services;
using Cash.Infrastructure.Workers;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Cash.Infrastructure.Configurations;

/// <summary>
/// Centraliza o registro dos serviços de persistência, repositórios, sessões e workers da camada de infraestrutura.
/// </summary>
public static class InfrastructureConfiguration
{
    /// <summary>
    /// Registra fonte de conexões PostgreSQL, repositórios transacionais, serviços de sessão e processamento da outbox.
    /// </summary>
    /// <param name="servicos">Coleção de serviços da aplicação.</param>
    /// <param name="obterConexao">Função adiada para resolver a string de conexão somente quando necessária.</param>
    /// <param name="outboxAtiva">Indica se o worker de despacho de avisos deve iniciar com a API.</param>
    public static void AddCashInfrastructure(
        this IServiceCollection servicos,
        Func<string> obterConexao,
        bool outboxAtiva)
    {
        servicos.AddSingleton(_ => NpgsqlDataSource.Create(obterConexao()));
        servicos.AddSingleton(TimeProvider.System);
        servicos.AddSingleton<IChavesProtecaoDadosRepository, ChavesProtecaoDadosRepository>();

        servicos.AddScoped<TransacaoDoUsuario>();
        servicos.AddScoped<ConfirmacaoFinanceira>();

        servicos.AddScoped<ISessaoRepository, SessaoRepository>();
        servicos.AddScoped<IPerfilRepository, PerfilRepository>();
        servicos.AddScoped<ISessaoWebService, SessaoWebService>();
        servicos.AddScoped<IValidadeSessaoRepository, ValidadeSessaoRepository>();

        servicos.AddScoped<ILancamentoRepository, LancamentoRepository>();
        servicos.AddScoped<ICartaoRepository, CartaoRepository>();
        servicos.AddScoped<IGastoFixoRepository, GastoFixoRepository>();
        servicos.AddScoped<IPlanejamentoRepository, PlanejamentoRepository>();
        servicos.AddScoped<IConsultaFinanceiraRepository, ConsultaFinanceiraRepository>();

        servicos.AddSingleton<SinalDeDespachoService>();
        servicos.AddScoped<OutboxAvisosService>();

        if (outboxAtiva)
        {
            servicos.AddHostedService<OutboxAvisosWorker>();
        }
    }

    /// <summary>
    /// Indica se uma exceção de infraestrutura representa indisponibilidade transitória traduzível para HTTP 503.
    /// </summary>
    /// <param name="erro">Exceção capturada no pipeline HTTP.</param>
    /// <returns><see langword="true"/> quando o erro corresponde a falha de acesso ao PostgreSQL.</returns>
    public static bool EhFalhaDeBanco(Exception erro) => erro is NpgsqlException;
}
