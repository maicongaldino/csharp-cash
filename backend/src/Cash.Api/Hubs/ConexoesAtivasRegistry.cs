using System.Collections.Concurrent;
using Cash.Application.Contracts.Autenticacao;

namespace Cash.Api.Hubs;

/// <summary>
/// Mantém em memória o registro entre conexões SignalR locais, usuários e sessões para entrega e revogação seletiva.
/// </summary>
public sealed class ConexoesAtivasRegistry
{
    internal sealed record ConexaoAtiva(string ConnectionId, Identidade Pessoa, long? ExpiraEmSegundosUnix, Action Encerrar);

    private readonly ConcurrentDictionary<string, ConexaoAtiva> _ativas = new();

    /// <summary>Quantidade atual de conexões registradas nesta instância da API.</summary>
    public int Quantidade => _ativas.Count;

    internal void Registrar(string connectionId, Identidade pessoa, long? expiraEmSegundosUnix, Action encerrar) =>
        _ativas[connectionId] = new ConexaoAtiva(connectionId, pessoa, expiraEmSegundosUnix, encerrar);

    internal void Remover(string connectionId) =>
        _ativas.TryRemove(connectionId, out _);

    internal IEnumerable<ConexaoAtiva> ObterPorUsuario(Guid usuario) =>
        _ativas.Values.Where(conexao => conexao.Pessoa.Usuario == usuario);
}
