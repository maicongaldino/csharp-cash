using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.TempoReal;
using Microsoft.AspNetCore.SignalR;

namespace Cash.Api.TempoReal;

/// <summary>
/// Revalida passivamente a sessão e a expiração de cada conexão antes de entregar avisos em tempo real.
/// </summary>
public sealed class NotificadorSignalR(
    ConexoesAtivas conexoes,
    IHubContext<AvisosHub> hub,
    IValidadeSessao validadeSessao,
    TimeProvider relogio) : INotificador
{
    /// <inheritdoc/>
    public async Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken cancellationToken)
    {
        foreach (var conexao in conexoes.ObterPorUsuario(usuario))
        {
            var tokenExpirado = conexao.ExpiraEmSegundosUnix <= relogio.GetUtcNow().ToUnixTimeSeconds();
            if (tokenExpirado || !await validadeSessao.AtivaAsync(conexao.Pessoa, cancellationToken))
            {
                conexao.Encerrar();
                continue;
            }

            await hub.Clients.Client(conexao.ConnectionId).SendAsync(aviso.Nome, aviso, cancellationToken);
        }
    }
}
