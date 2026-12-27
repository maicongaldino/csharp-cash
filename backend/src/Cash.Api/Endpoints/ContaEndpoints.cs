using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using Cash.Api.Authentication;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints;

/// <summary>Cadastro, confirmação e recuperação sem emissão de cookie de sessão.</summary>
internal static class ContaEndpoints
{
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    internal sealed class Pedido
    {
        public string? Email
        {
            get; init;
        }
        public string? Senha
        {
            get; init;
        }
        public string? Codigo
        {
            get; init;
        }
        public string? Nome
        {
            get; init;
        }
    }

    private enum Operacao
    {
        Registrar, Reenviar, Recuperar, Confirmar, Redefinir
    }

    internal static void Mapear(RouteGroupBuilder grupo)
    {
        Registrar("/registrar", Operacao.Registrar);
        Registrar("/reenviar-confirmacao", Operacao.Reenviar);
        Registrar("/recuperar-senha", Operacao.Recuperar);
        Registrar("/confirmar-email", Operacao.Confirmar);
        Registrar("/redefinir-senha", Operacao.Redefinir);

        void Registrar(string rota, Operacao operacao)
        {
            grupo.MapPost(rota, (Pedido pedido, IContaProvider provider, ISessaoRepository sessoes,
                LimiteCodigo limite, CancellationToken ct) => ExecutarAsync(operacao, pedido, provider, sessoes, limite, ct))
                .AllowAnonymous().AddEndpointFilter(ValidarEntradaAsync);
        }
    }

    private static async ValueTask<object?> ValidarEntradaAsync(EndpointFilterInvocationContext chamada, EndpointFilterDelegate proximo)
    {
        var contexto = chamada.HttpContext;
        var servicos = contexto.RequestServices;
        if (!AutenticacaoEndpoints.PodeIniciarLoginWeb(contexto, servicos.GetRequiredService<IConfiguration>())
            || contexto.Request.QueryString.HasValue
            || !await servicos.GetRequiredService<IAntiforgery>().IsRequestValidAsync(contexto))
        {
            return Results.StatusCode(StatusCodes.Status403Forbidden);
        }
        return await proximo(chamada);
    }

    private static async Task<IResult> ExecutarAsync(Operacao operacao, Pedido pedido, IContaProvider provider,
        ISessaoRepository sessoes, LimiteCodigo limite, CancellationToken ct)
    {
        var email = pedido.Email?.Trim();
        var verifica = operacao is Operacao.Confirmar or Operacao.Redefinir;
        var exigeSenha = operacao is Operacao.Registrar or Operacao.Redefinir;
        var aceitaNome = operacao == Operacao.Registrar;
        var nomeValido = aceitaNome
            ? PoliticaNomeUsuario.TentarNormalizar(pedido.Nome, out var nomeNormalizado)
            : (nomeNormalizado = null) is null && pedido.Nome is null;

        if (email is not { Length: <= 254 } || !new EmailAddressAttribute().IsValid(email)
            || !nomeValido
            || (exigeSenha ? !PoliticaSenha.Aceita(pedido.Senha) : pedido.Senha is not null)
            || (verifica ? pedido.Codigo is not { Length: >= 6 and <= 10 } || !pedido.Codigo.All(char.IsAsciiDigit) : pedido.Codigo is not null))
        {
            return Results.BadRequest();
        }

        if (!limite.Permitir(email, verifica))
        {
            return verifica ? Results.StatusCode(StatusCodes.Status429TooManyRequests) : Results.Accepted();
        }

        if (verifica)
        {
            var sucesso = operacao == Operacao.Confirmar
                ? await provider.ConfirmarAsync(email, pedido.Codigo!, ct)
                : await provider.RedefinirAsync(email, pedido.Codigo!, pedido.Senha!, sessoes, ct);
            return sucesso ? Results.NoContent() : Results.BadRequest();
        }

        if (operacao == Operacao.Registrar)
        {
            await provider.RegistrarAsync(email, pedido.Senha!, nomeNormalizado, ct);
        }
        else
        {
            await provider.SolicitarCodigoAsync(email, operacao == Operacao.Recuperar, ct);
        }
        return Results.Accepted();
    }
}
