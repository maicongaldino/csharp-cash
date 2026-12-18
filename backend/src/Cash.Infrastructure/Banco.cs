using Microsoft.EntityFrameworkCore;
using Npgsql;
using Cash.Application;

namespace Cash.Infrastructure;

public sealed class Banco(DbContextOptions<Banco> options) : DbContext(options);

public sealed class Sessoes(NpgsqlDataSource fonte) : ISessoes
{
  public async Task<Identidade?> ConsultarAsync(Identidade? bearer, byte[]? referencia, CancellationToken ct)
  {
    if ((bearer is null) == (referencia is null)) return null;
    if (bearer is not null)
    {
      await using var registro = fonte.CreateCommand("""
        INSERT INTO privado.sessoes(id,usuario)
        SELECT $1,$2 WHERE privado.ativa($1,$2)
        ON CONFLICT DO NOTHING
        """);
      registro.Parameters.AddWithValue(bearer.Sessao);
      registro.Parameters.AddWithValue(bearer.Usuario);
      await registro.ExecuteNonQueryAsync(ct);
    }
    await using var cmd = fonte.CreateCommand("""
            UPDATE privado.sessoes s SET atividade = now()
            WHERE ((s.usuario = $1 AND s.id = $2 AND s.referencia IS NULL)
                OR (s.referencia = $3 AND s.referencia IS NOT NULL AND s.credencial IS NOT NULL))
              AND NOT s.revogada AND s.expira > now()
              AND s.atividade > now() - interval '30 minutes'
              AND privado.ativa(s.id,s.usuario)
            RETURNING s.usuario, s.id
            """);
    cmd.Parameters.AddWithValue(bearer?.Usuario ?? Guid.Empty);
    cmd.Parameters.AddWithValue(bearer?.Sessao ?? Guid.Empty);
    cmd.Parameters.AddWithValue(referencia ?? Array.Empty<byte>());
    await using var reader = await cmd.ExecuteReaderAsync(ct);
    return await reader.ReadAsync(ct) ? new(reader.GetGuid(0), reader.GetGuid(1)) : null;
  }

  public async Task RevogarAsync(Identidade identidade, bool todas, CancellationToken ct)
  {
    await using var cn = await fonte.OpenConnectionAsync(ct);
    await using var tx = await cn.BeginTransactionAsync(ct);
    if (todas)
    {
      await using var barreira = new NpgsqlCommand("""
        INSERT INTO privado.revogacoes(usuario,ate) VALUES($1,clock_timestamp())
        ON CONFLICT(usuario) DO UPDATE SET ate=greatest(privado.revogacoes.ate,excluded.ate)
        """, cn);
      barreira.Parameters.AddWithValue(identidade.Usuario);
      await barreira.ExecuteNonQueryAsync(ct);
    }
    await using var cmd = new NpgsqlCommand("""
            UPDATE privado.sessoes SET revogada=true, credencial=null, versao=versao+1
            WHERE usuario=$1 AND (id=$2 OR $3)
            """, cn);
    cmd.Parameters.AddWithValue(identidade.Usuario);
    cmd.Parameters.AddWithValue(identidade.Sessao);
    cmd.Parameters.AddWithValue(todas);
    await cmd.ExecuteNonQueryAsync(ct);
    await tx.CommitAsync(ct);
  }
}
