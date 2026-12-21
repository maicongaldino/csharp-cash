using Cash.Application;
using System.Collections.Concurrent;

namespace Cash.Api.TempoReal;

/// <summary>Mantém a relação entre conexões locais, sessões e usuários para revogação seletiva.</summary>
public sealed class ConexoesAtivas
{
  internal sealed record Conexao(Identidade Pessoa, long? Expira, Action Encerrar);
  internal ConcurrentDictionary<string, Conexao> Ativas { get; } = new();
  public int Quantidade => Ativas.Count;
}
