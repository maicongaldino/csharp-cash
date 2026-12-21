using Cash.Application;
using Npgsql;

namespace Cash.Infrastructure;

public sealed class ValidadeSessao(NpgsqlDataSource fonte) : IValidadeSessao
{
  public async Task<bool> AtivaAsync(Identidade pessoa, CancellationToken ct)
  {
    // Avisos passivos não renovam a janela de inatividade.
    await using var cmd = fonte.CreateCommand("""
      SELECT EXISTS (SELECT FROM privado.sessoes s WHERE usuario=$1 AND id=$2
        AND NOT revogada AND expira>now() AND atividade>now()-interval '30 minutes'
        AND (referencia IS NULL OR credencial IS NOT NULL)
        AND privado.ativa(s.id,s.usuario))
      """);
    cmd.Parameters.AddWithValue(pessoa.Usuario);
    cmd.Parameters.AddWithValue(pessoa.Sessao);
    return await cmd.ExecuteScalarAsync(ct) is true;
  }
}
