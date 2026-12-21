using Cash.Api.Authentication;
using Cash.Application.Contratos.Autenticacao;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Cash.Api.Hubs;

/// <summary>
/// Hub SignalR autenticado que associa cada conexão WebSocket à sessão validada até o encerramento.
/// </summary>
[Authorize]
public sealed class AvisosHub(ConexoesAtivasRegistry conexoes) : Hub
{
    /// <summary>Rota pública do hub de avisos em tempo real.</summary>
    public const string Caminho = "/hub/avisos";

    /// <inheritdoc/>
    public override Task OnConnectedAsync()
    {
        var pessoa = Identidade.Criar(
            Context.User?.FindFirst("sub")?.Value,
            Context.User?.FindFirst("session_id")?.Value);

        var ehBearer = PoliticaDeEntrada.Esquema(Context.GetHttpContext()!.Request) == PoliticaDeEntrada.EsquemaBearer;
        var expira = long.TryParse(Context.User?.FindFirst("exp")?.Value, out var segundos)
            ? segundos
            : (long?)null;

        if (pessoa is null || (ehBearer && expira is null))
        {
            Context.Abort();
        }
        else
        {
            conexoes.Registrar(Context.ConnectionId, pessoa, expira, Context.Abort);
        }

        return base.OnConnectedAsync();
    }

    /// <inheritdoc/>
    public override Task OnDisconnectedAsync(Exception? exception)
    {
        conexoes.Remover(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }
}
