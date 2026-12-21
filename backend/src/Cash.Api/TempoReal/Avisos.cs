using Cash.Application;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Cash.Api.TempoReal;

/// <summary>Associa conexões SignalR autenticadas à sessão até a desconexão.</summary>
[Authorize]
public sealed class Avisos(ConexoesAtivas conexoes) : Hub
{
  public const string Caminho = "/hub/avisos";

  public override Task OnConnectedAsync()
  {
    var pessoa = Identidade.Criar(Context.User?.FindFirst("sub")?.Value,
      Context.User?.FindFirst("session_id")?.Value);
    var bearer = Entrada.Esquema(Context.GetHttpContext()!.Request) == "Bearer";
    var expira = long.TryParse(Context.User?.FindFirst("exp")?.Value, out var segundos) ? segundos : (long?)null;
    if (pessoa == null || (bearer && expira == null)) Context.Abort();
    else conexoes.Ativas[Context.ConnectionId] = new(pessoa, expira, Context.Abort);
    return base.OnConnectedAsync();
  }

  public override Task OnDisconnectedAsync(Exception? erro)
  {
    conexoes.Ativas.TryRemove(Context.ConnectionId, out _);
    return base.OnDisconnectedAsync(erro);
  }
}
