using Cash.Application;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using System.Collections.Concurrent;

namespace Cash.Api.TempoReal;

public sealed class Conexoes
{
  internal sealed record Conexao(Identidade Pessoa, long? Expira, Action Encerrar);
  internal ConcurrentDictionary<string, Conexao> Ativas { get; } = new();
  public int Quantidade => Ativas.Count;
}

[Authorize]
public sealed class Avisos(Conexoes conexoes) : Hub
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

public sealed class Notificador(Conexoes conexoes, IHubContext<Avisos> hub,
  IValidadeSessao sessoes, TimeProvider relogio) : INotificador
{
  public async Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken ct)
  {
    foreach (var (id, conexao) in conexoes.Ativas)
    {
      if (conexao.Pessoa.Usuario != usuario) continue;
      if (!await sessoes.AtivaAsync(conexao.Pessoa, ct) ||
          conexao.Expira <= relogio.GetUtcNow().ToUnixTimeSeconds())
      {
        conexao.Encerrar();
        continue;
      }
      await hub.Clients.Client(id).SendAsync(aviso.Nome, aviso, ct);
    }
  }
}
