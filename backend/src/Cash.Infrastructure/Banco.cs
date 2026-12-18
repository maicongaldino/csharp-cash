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
    await using var cmd = fonte.CreateCommand("""
            UPDATE privado.sessoes s SET atividade = now()
            WHERE ((s.usuario = $1 AND s.id = $2 AND s.referencia IS NULL)
                OR (s.referencia = $3 AND s.referencia IS NOT NULL))
              AND NOT s.revogada AND s.expira > now()
              AND s.atividade > now() - interval '30 minutes'
              AND EXISTS (SELECT FROM privado.ativas a WHERE a.id=s.id AND a.usuario=s.usuario)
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
    await using var cmd = fonte.CreateCommand("""
            UPDATE privado.sessoes SET revogada=true, credencial=null, versao=versao+1
            WHERE usuario=$1 AND (id=$2 OR $3)
            """);
    cmd.Parameters.AddWithValue(identidade.Usuario);
    cmd.Parameters.AddWithValue(identidade.Sessao);
    cmd.Parameters.AddWithValue(todas);
    await cmd.ExecuteNonQueryAsync(ct);
  }
}
