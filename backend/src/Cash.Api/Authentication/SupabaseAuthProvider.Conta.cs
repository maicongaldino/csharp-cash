using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;
using Cash.Application.Contracts.Autenticacao;

namespace Cash.Api.Authentication;

public sealed partial class SupabaseAuthProvider : IContaProvider
{
    private sealed record UsuarioAdminResposta([property: JsonPropertyName("email")] string? Email);
    /// <inheritdoc/>
    public Task RegistrarAsync(string email, string senha, string? nome, CancellationToken cancellationToken)
    {
        object corpo = string.IsNullOrWhiteSpace(nome)
            ? new {
                email,
                password = senha
            }
            : new {
                email,
                password = senha,
                data = new {
                    nome
                }
            };

        return SolicitarAsync("signup", corpo, cancellationToken);
    }

    /// <inheritdoc/>
    public Task SolicitarCodigoAsync(string email, bool recuperacao, CancellationToken cancellationToken) =>
        recuperacao
            ? SolicitarAsync("recover", new {
                email
            }, cancellationToken)
            : SolicitarAsync("resend", new {
                email,
                type = "signup"
            }, cancellationToken);

    private async Task SolicitarAsync(string rota, object dados, CancellationToken cancellationToken)
    {
        var origem = configuracao["Auth:OrigemWeb"];
        if (!Uri.TryCreate(origem, UriKind.Absolute, out var uri)
            || uri.Scheme != Uri.UriSchemeHttps || origem != uri.GetLeftPart(UriPartial.Authority)
            || uri.UserInfo.Length != 0)
        {
            throw new HttpRequestException();
        }

        using var resposta = await EnviarAsync(HttpMethod.Post,
            rota + "?redirect_to=" + Uri.EscapeDataString(origem + "/entrar"), dados, null, cancellationToken);
        // Também para contas existentes e limites por destinatário: resposta pública uniforme.
    }

    /// <inheritdoc/>
    public async Task<bool> ConfirmarAsync(string email, string codigo, CancellationToken cancellationToken)
    {
        var acesso = await VerificarAsync(email, codigo, "signup", cancellationToken);
        if (acesso is null)
        {
            return false;
        }

        await EncerrarAsync(acesso, "local");
        return true;
    }

    /// <inheritdoc/>
    public async Task<bool> RedefinirAsync(string email, string codigo, string senha, ISessaoRepository sessoes, CancellationToken cancellationToken)
    {
        var acesso = await VerificarAsync(email, codigo, "recovery", cancellationToken);
        if (acesso is null)
        {
            return false;
        }

        // Uma desconexão do navegador não pode interromper a revogação.
        var jwt = opcoesJwt.Get(PoliticaDeEntrada.EsquemaBearer);
        var identidade = await ValidarAccessTokenAsync(jwt, acesso, CancellationToken.None);
        if (identidade is null)
        {
            return false;
        }

        try
        {
            // Falha fechada antes da mutação, inclusive em caso de perda da resposta.
            await sessoes.RevogarAsync(identidade, true, CancellationToken.None);
            using var resposta = await EnviarAsync(HttpMethod.Put, "user", new {
                password = senha
            }, acesso, CancellationToken.None);
            return resposta.IsSuccessStatusCode;
        }
        finally
        {
            try
            {
                await EncerrarAsync(acesso, "global");
            }
            finally
            {
                await sessoes.RevogarAsync(identidade, true, CancellationToken.None);
            }
        }
    }

    /// <inheritdoc/>
    public async Task<bool> SolicitarExclusaoAsync(Guid usuario, CancellationToken cancellationToken)
    {
        var email = await ConsultarEmailAdminAsync(usuario, cancellationToken);
        if (string.IsNullOrWhiteSpace(email))
        {
            throw new HttpRequestException();
        }

        using var resposta = await EnviarAsync(HttpMethod.Post, "otp", new {
            email,
            create_user = false
        }, null, cancellationToken);
        if (resposta.StatusCode == HttpStatusCode.TooManyRequests)
        {
            return false;
        }
        if (!resposta.IsSuccessStatusCode)
        {
            throw new HttpRequestException();
        }

        return true;
    }

    /// <inheritdoc/>
    public async Task<bool> ConfirmarExclusaoAsync(
        Identidade identidade,
        string codigo,
        ISessaoRepository sessoes,
        CancellationToken cancellationToken)
    {
        var email = await ConsultarEmailAdminAsync(identidade.Usuario, cancellationToken);
        if (string.IsNullOrWhiteSpace(email))
        {
            return false;
        }

        var acesso = await VerificarAsync(email, codigo, "email", cancellationToken);
        if (acesso is null)
        {
            return false;
        }

        var jwt = opcoesJwt.Get(PoliticaDeEntrada.EsquemaBearer);
        var confirmada = await ValidarAccessTokenAsync(jwt, acesso, CancellationToken.None);
        if (confirmada is null || confirmada.Usuario != identidade.Usuario)
        {
            return false;
        }

        // Uma desconexão do cliente não pode interromper revogação, exclusão no provedor e limpeza de dados.
        await sessoes.RevogarAsync(identidade, true, CancellationToken.None);
        await EncerrarAsync(acesso, "global");

        using var exclusao = await EnviarAdminAsync(HttpMethod.Delete, $"admin/users/{identidade.Usuario:D}", CancellationToken.None);
        if (!exclusao.IsSuccessStatusCode && exclusao.StatusCode != HttpStatusCode.NotFound)
        {
            throw new HttpRequestException();
        }

        await sessoes.ExcluirDadosUsuarioAsync(identidade.Usuario, CancellationToken.None);
        return true;
    }

    private async Task<string?> ConsultarEmailAdminAsync(Guid usuario, CancellationToken cancellationToken)
    {
        using var resposta = await EnviarAdminAsync(HttpMethod.Get, $"admin/users/{usuario:D}", cancellationToken);
        if (resposta.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }
        if (!resposta.IsSuccessStatusCode)
        {
            throw new HttpRequestException();
        }

        try
        {
            var dados = await resposta.Content.ReadFromJsonAsync<UsuarioAdminResposta>(cancellationToken);
            return string.IsNullOrWhiteSpace(dados?.Email) ? null : dados.Email.Trim();
        }
        catch (JsonException)
        {
            throw new HttpRequestException();
        }
    }

    private async Task<HttpResponseMessage> EnviarAdminAsync(HttpMethod metodo, string rota, CancellationToken cancellationToken)
    {
        var autoridade = opcoesJwt.Get(PoliticaDeEntrada.EsquemaBearer).Authority;
        var chaveAdmin = configuracao["Auth:AdminKey"];
        if (!Uri.TryCreate(autoridade, UriKind.Absolute, out var emissor)
            || emissor.Scheme != Uri.UriSchemeHttps || string.IsNullOrWhiteSpace(chaveAdmin))
        {
            throw new HttpRequestException();
        }

        using var pedido = new HttpRequestMessage(metodo, emissor.AbsoluteUri.TrimEnd('/') + "/" + rota);
        pedido.Headers.Add("apikey", chaveAdmin);
        pedido.Headers.Authorization = new AuthenticationHeaderValue("Bearer", chaveAdmin);

        var resposta = await cliente.SendAsync(pedido, cancellationToken);
        if (!resposta.IsSuccessStatusCode && resposta.StatusCode != HttpStatusCode.NotFound)
        {
            resposta.Dispose();
            throw new HttpRequestException();
        }
        return resposta;
    }

    private async Task EncerrarAsync(string acesso, string escopo)
    {
        using var resposta = await EnviarAsync(HttpMethod.Post, "logout?scope=" + escopo, null, acesso, CancellationToken.None);
        resposta.EnsureSuccessStatusCode();
    }

    private async Task<string?> VerificarAsync(string email, string token, string type, CancellationToken cancellationToken)
    {
        using var resposta = await EnviarAsync(HttpMethod.Post, "verify", new {
            email,
            token,
            type
        }, null, cancellationToken);
        if (!resposta.IsSuccessStatusCode)
        {
            return null;
        }

        try
        {
            var dados = await resposta.Content.ReadFromJsonAsync<TokensResposta>(cancellationToken);
            return string.IsNullOrWhiteSpace(dados?.Access) ? null : dados.Access;
        }
        catch (JsonException)
        {
            throw new HttpRequestException();
        }
    }

    private async Task<HttpResponseMessage> EnviarAsync(HttpMethod metodo, string rota, object? corpo, string? acesso, CancellationToken cancellationToken)
    {
        var autoridade = opcoesJwt.Get(PoliticaDeEntrada.EsquemaBearer).Authority;
        var chave = configuracao["Auth:PublicKey"];
        if (!Uri.TryCreate(autoridade, UriKind.Absolute, out var emissor)
            || emissor.Scheme != Uri.UriSchemeHttps || string.IsNullOrWhiteSpace(chave))
        {
            throw new HttpRequestException();
        }

        using var pedido = new HttpRequestMessage(metodo, emissor.AbsoluteUri.TrimEnd('/') + "/" + rota);
        pedido.Headers.Add("apikey", chave);
        if (corpo is not null)
        {
            pedido.Content = JsonContent.Create(corpo);
        }
        if (acesso is not null)
        {
            pedido.Headers.Authorization = new AuthenticationHeaderValue("Bearer", acesso);
        }

        var resposta = await cliente.SendAsync(pedido, cancellationToken);
        if (!resposta.IsSuccessStatusCode && resposta.StatusCode is not
            (HttpStatusCode.BadRequest or HttpStatusCode.Forbidden or HttpStatusCode.UnprocessableEntity or HttpStatusCode.TooManyRequests))
        {
            resposta.Dispose();
            throw new HttpRequestException();
        }
        return resposta;
    }
}
