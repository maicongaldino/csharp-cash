using Cash.Application.Contratos.Lancamentos;
using Cash.Domain;
using Npgsql;

namespace Cash.Infrastructure.GastosFixos;

/// <summary>
/// Bloqueia a linha do gasto fixo e obtém a última condição iniciada até a competência informada.
/// </summary>
internal sealed class ConsultaDeVigencia(NpgsqlConnection conexao) : IConsultaVigencia
{
    private const string SqlConsultarVigencia = """
        SELECT fixos.versao,
               condicoes.descricao,
               condicoes.categoria,
               condicoes.inicio,
               fixos.fim,
               condicoes.centavos
        FROM financeiro.fixos AS fixos
        JOIN financeiro.condicoes AS condicoes
          ON (fixos.usuario, fixos.id) = (condicoes.usuario, condicoes.fixo)
        WHERE fixos.id = $1
          AND condicoes.inicio <= $2
        ORDER BY condicoes.inicio DESC
        LIMIT 1
        FOR UPDATE OF fixos
        """;

    /// <inheritdoc/>
    public async Task<CondicaoDoFixo?> BuscarAsync(
        Guid fixoId,
        DateOnly competencia,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(SqlConsultarVigencia, conexao);
        comando.Parameters.AddWithValue(fixoId);
        comando.Parameters.AddWithValue(competencia);

        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
        if (!await leitor.ReadAsync(cancellationToken))
        {
            return null;
        }

        var versao = leitor.GetInt64(0);
        var descricao = leitor.GetString(1);
        var categoria = leitor.GetString(2);
        var inicio = leitor.GetFieldValue<DateOnly>(3);
        var fim = leitor.IsDBNull(4) ? (DateOnly?)null : leitor.GetFieldValue<DateOnly>(4);
        var centavos = leitor.GetInt64(5);

        return new CondicaoDoFixo(versao, descricao, categoria, new Vigencia(inicio, fim, centavos));
    }
}
