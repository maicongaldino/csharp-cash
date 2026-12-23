using System.Diagnostics.CodeAnalysis;
using Cash.Application.Contracts.Exceptions;
using Cash.Domain.Exceptions;
using Cash.Domain.ValueObjects;
using Npgsql;

namespace Cash.Infrastructure.Data;

/// <summary>
/// Auxilia operações SQL com controle otimista de versão e validação de teto monetário agregado.
/// </summary>
internal static class EscritaVersionada
{
    /// <summary>
    /// Executa um comando DML exigindo exatamente uma linha afetada para detectar edição concorrente ou criação duplicada.
    /// </summary>
    [SuppressMessage(
        "Security",
        "CA2100:Review SQL queries for security vulnerabilities",
        Justification = "Aceita exclusivamente consultas SQL constantes internas com valores vinculados via parâmetros Npgsql.")]
    internal static async Task GravarAsync(
        NpgsqlConnection conexao,
        string sql,
        CancellationToken cancellationToken,
        params object?[] parametros)
    {
        await using var comando = new NpgsqlCommand(sql, conexao);

        foreach (var valor in parametros)
        {
            comando.Parameters.AddWithValue(valor ?? DBNull.Value);
        }

        if (await comando.ExecuteNonQueryAsync(cancellationToken) != 1)
        {
            throw new VersaoDivergenteException("A alteração concorreu com outra versão ou tentou criar um registro já existente.");
        }
    }

    /// <summary>
    /// Executa uma consulta de soma agregada e rejeita a operação caso o total da conta ultrapasse <see cref="Dinheiro.LimiteCentavos"/>.
    /// </summary>
    [SuppressMessage(
        "Security",
        "CA2100:Review SQL queries for security vulnerabilities",
        Justification = "Aceita exclusivamente consultas SQL constantes internas sem interpolação de entrada externa.")]
    internal static async Task ValidarTotalAsync(
        NpgsqlConnection conexao,
        string sql,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(sql, conexao);

        if (await comando.ExecuteScalarAsync(cancellationToken) is decimal total && total > Dinheiro.LimiteCentavos)
        {
            throw new RegraInvalidaException("O total agregado da conta excede o limite monetário suportado.");
        }
    }
}
