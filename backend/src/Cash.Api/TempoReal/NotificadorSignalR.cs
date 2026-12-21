using Cash.Application;
using Microsoft.AspNetCore.SignalR;

namespace Cash.Api.TempoReal;

/// <summary>Revalida cada sessão antes de enviar o aviso à conexão correspondente.</summary>
public sealed class NotificadorSignalR(ConexoesAtivas conexoes, IHubContext<Avisos> hub,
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
