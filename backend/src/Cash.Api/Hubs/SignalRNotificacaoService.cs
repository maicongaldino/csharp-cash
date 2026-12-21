using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.TempoReal;
using Microsoft.AspNetCore.SignalR;

namespace Cash.Api.Hubs;

/// <summary>
/// Serviço SignalR que revalida passivamente a expiração do token e a validade da sessão antes de entregar avisos em tempo real.
/// </summary>
public sealed class SignalRNotificacaoService(
    ConexoesAtivasRegistry conexoes,
    IHubContext<AvisosHub> hub,
    IValidadeSessaoRepository validadeSessaoRepository,
    TimeProvider relogio) : INotificacaoTempoRealService
{
    /// <inheritdoc/>
    public async Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken cancellationToken)
    {
        foreach (var conexao in conexoes.ObterPorUsuario(usuario))
        {
            var tokenExpirado = conexao.ExpiraEmSegundosUnix <= relogio.GetUtcNow().ToUnixTimeSeconds();
            if (tokenExpirado || !await validadeSessaoRepository.AtivaAsync(conexao.Pessoa, cancellationToken))
            {
                conexao.Encerrar();
                continue;
            }

            await hub.Clients.Client(conexao.ConnectionId).SendAsync(aviso.Nome, aviso, cancellationToken);
        }
    }
}
