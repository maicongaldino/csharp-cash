using Cash.Application.Cartoes;
using Cash.Application.Consultas;
using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Lancamentos;
using Cash.Application.GastosFixos;
using Cash.Application.Planejamento;
using Cash.Infrastructure.Autenticacao;
using Cash.Infrastructure.Cartoes;
using Cash.Infrastructure.Consultas;
using Cash.Infrastructure.GastosFixos;
using Cash.Infrastructure.Outbox;
using Cash.Infrastructure.Persistencia;
using Cash.Infrastructure.Planejamento;
using Cash.Infrastructure.Transacoes;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace Cash.Infrastructure;

/// <summary>
/// Centraliza o registro dos serviços de persistência, identidade em banco e outbox da camada de infraestrutura.
/// </summary>
public static class DependenciasInfraestrutura
{
    /// <summary>
    /// Registra fonte de conexões PostgreSQL, repositórios transacionais, sessões e processamento da outbox.
    /// </summary>
    /// <param name="servicos">Coleção de serviços da aplicação.</param>
    /// <param name="obterConexao">Função adiada para resolver a string de conexão somente quando necessária.</param>
    /// <param name="outboxAtiva">Indica se o serviço hospedado de despacho de avisos deve iniciar com a API.</param>
    public static void RegistrarInfraestrutura(
        this IServiceCollection servicos,
        Func<string> obterConexao,
        bool outboxAtiva)
    {
        servicos.AddSingleton(_ => NpgsqlDataSource.Create(obterConexao()));
        servicos.AddSingleton(TimeProvider.System);

        servicos.AddScoped<TransacaoDoUsuario>();
        servicos.AddScoped<ConfirmacaoFinanceira>();
        servicos.AddScoped<ISessoes, Sessoes>();
        servicos.AddScoped<ISessoesWeb, RegistroSessaoWeb>();
        servicos.AddScoped<IValidadeSessao, ValidadeSessao>();

        servicos.AddScoped<IRegistroLancamento, RegistroLancamento>();
        servicos.AddScoped<IEscritaCartao, EscritaCartao>();
        servicos.AddScoped<IEscritaFixo, EscritaFixo>();
        servicos.AddScoped<IEscritaPlano, EscritaPlano>();
        servicos.AddScoped<ILeituraFinanceira, LeituraFinanceira>();

        servicos.AddSingleton<SinalDeDespacho>();
        servicos.AddScoped<LoteDeAvisos>();

        if (outboxAtiva)
        {
            servicos.AddHostedService<DespachanteDeAvisos>();
        }
    }

    /// <summary>
    /// Indica se uma exceção de infraestrutura representa indisponibilidade transitória traduzível para HTTP 503.
    /// </summary>
    /// <param name="erro">Exceção capturada no pipeline HTTP.</param>
    /// <returns><see langword="true"/> quando o erro corresponde a falha de acesso ao PostgreSQL.</returns>
    public static bool EhFalhaDeBanco(Exception erro) => erro is NpgsqlException;
}
