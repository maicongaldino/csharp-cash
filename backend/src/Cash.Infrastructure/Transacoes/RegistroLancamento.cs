using Cash.Application;
using Cash.Domain;
using Npgsql;

namespace Cash.Infrastructure;

public sealed class RegistroLancamento(ConfirmacaoFinanceira confirmacao) : IRegistroLancamento
{
  /// <inheritdoc/>
  public Task<Recibo> ExecutarAsync<T>(Identidade pessoa, Guid chave, T comando,
    Func<IConsultaVigencia, CancellationToken, Task<Lancamento>> preparar, CancellationToken ct) =>
    confirmacao.ExecutarAsync(pessoa, chave, comando, async (conexao, token) =>
    {
      var item = await preparar(new ConsultaDeVigencia(conexao), token);
      await using var soma = new NpgsqlCommand(
        "SELECT coalesce(sum(centavos),0)::bigint FROM financeiro.transacoes", conexao);
      item.Validar((long)(await soma.ExecuteScalarAsync(token))!);
      if (item.Cartao is Guid id)
      {
        await using var cartao = new NpgsqlCommand(
          "SELECT arquivado FROM financeiro.cartoes WHERE id=$1 FOR SHARE", conexao);
        cartao.Parameters.AddWithValue(id);
        if (await cartao.ExecuteScalarAsync(token) is not bool arquivado ||
            !new Cartao(arquivado).AceitaNovoVinculo) throw new RegraInvalida();
      }
      await using var gravar = new NpgsqlCommand("""
        INSERT INTO financeiro.transacoes
          (id,tipo,descricao,categoria,centavos,data,meio,cartao,fixo,competencia)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT DO NOTHING
        """, conexao);
      foreach (var valor in new object?[] { item.Id, item.Tipo, item.Descricao, item.Categoria,
        item.Centavos, item.Data, item.Meio, item.Cartao, item.Fixo, item.Competencia })
        gravar.Parameters.AddWithValue(valor ?? DBNull.Value);
      if (await gravar.ExecuteNonQueryAsync(token) != 1) throw new Conflito();
      return (item.Id, 1);
    }, ct);
}
