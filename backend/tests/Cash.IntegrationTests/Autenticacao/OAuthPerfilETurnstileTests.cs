using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Web;
using Cash.Api.Authentication;
using Cash.Application.Contracts.Autenticacao;
using Cash.Infrastructure.Data;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace Cash.IntegrationTests.Autenticacao;

/// <summary>
/// Valida OAuth Google (PKCE/state/anti-open-redirect), nome/apelido do perfil, CAPTCHA adaptativo com Cloudflare Turnstile
/// e paridade do script SQL idempotente sem depender de container Docker.
/// </summary>
public sealed class OAuthPerfilETurnstileTests
{
    private const string OrigemWeb = "https://homologacao.cash.invalid";

    private sealed class SessaoWebStub(string? referenciaFixa = null) : ISessaoWebService
    {
        public string? UltimaReferencia
        {
            get; private set;
        }

        public Task<string?> AbrirAsync(Credencial credencial, CancellationToken cancellationToken)
        {
            UltimaReferencia = referenciaFixa ?? Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));
            return Task.FromResult<string?>(UltimaReferencia);
        }

        public Task<bool> RenovarAsync(Identidade identidade, CancellationToken cancellationToken) =>
            Task.FromResult(true);
    }

    private sealed class OAuthSupabaseStub(Func<string> gerarJwt) : HttpMessageHandler
    {
        public string? UltimoAuthCode
        {
            get; private set;
        }

        public string? UltimoCodeVerifier
        {
            get; private set;
        }

        public string? UltimoProviderIdToken
        {
            get; private set;
        }

        public string? UltimoIdToken
        {
            get; private set;
        }

        public string? UltimoNonce
        {
            get; private set;
        }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            if (request.RequestUri?.PathAndQuery == "/auth/v1/token?grant_type=pkce")
            {
                var corpo = await request.Content!.ReadFromJsonAsync<JsonElement>(cancellationToken);
                UltimoAuthCode = corpo.GetProperty("auth_code").GetString();
                UltimoCodeVerifier = corpo.GetProperty("code_verifier").GetString();

                return new HttpResponseMessage(HttpStatusCode.OK) {
                    Content = JsonContent.Create(new {
                        access_token = gerarJwt(),
                        refresh_token = "refresh-google-sintetico"
                    })
                };
            }

            if (request.RequestUri?.PathAndQuery == "/auth/v1/token?grant_type=id_token")
            {
                var corpo = await request.Content!.ReadFromJsonAsync<JsonElement>(cancellationToken);
                UltimoProviderIdToken = corpo.GetProperty("provider").GetString();
                UltimoIdToken = corpo.GetProperty("id_token").GetString();
                UltimoNonce = corpo.GetProperty("nonce").GetString();

                return new HttpResponseMessage(HttpStatusCode.OK) {
                    Content = JsonContent.Create(new {
                        access_token = gerarJwt(),
                        refresh_token = "refresh-google-idtoken-sintetico"
                    })
                };
            }

            if (request.RequestUri?.PathAndQuery == "/auth/v1/token?grant_type=password")
            {
                var corpo = await request.Content!.ReadFromJsonAsync<JsonElement>(cancellationToken);
                var senha = corpo.GetProperty("password").GetString();
                if (senha == "senha-correta-longa")
                {
                    return new HttpResponseMessage(HttpStatusCode.OK) {
                        Content = JsonContent.Create(new {
                            access_token = gerarJwt(),
                            refresh_token = "refresh-senha-sintetico"
                        })
                    };
                }

                return new HttpResponseMessage(HttpStatusCode.BadRequest);
            }

            return new HttpResponseMessage(HttpStatusCode.InternalServerError);
        }
    }

    private sealed class GoogleOAuthClientStub(string? idTokenRetorno) : IGoogleOAuthClient
    {
        public int TotalChamadas
        {
            get; private set;
        }

        public string? UltimoCodigo
        {
            get; private set;
        }

        public string? UltimoVerificadorPkce
        {
            get; private set;
        }

        public string? UltimaRedirectUri
        {
            get; private set;
        }

        public Task<string?> TrocarCodigoPorIdTokenAsync(
            string codigoAutorizacao,
            string verificadorPkce,
            string redirectUri,
            CancellationToken cancellationToken)
        {
            TotalChamadas++;
            UltimoCodigo = codigoAutorizacao;
            UltimoVerificadorPkce = verificadorPkce;
            UltimaRedirectUri = redirectUri;
            return Task.FromResult(idTokenRetorno);
        }
    }

    private sealed class TurnstileHttpStub(Func<Dictionary<string, string>, HttpResponseMessage> responder) : HttpMessageHandler
    {
        public int TotalChamadas
        {
            get; private set;
        }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            TotalChamadas++;
            var texto = await request.Content!.ReadAsStringAsync(cancellationToken);
            var pares = HttpUtility.ParseQueryString(texto);
            var dados = pares.AllKeys
                .Where(chave => chave is not null)
                .ToDictionary(chave => chave!, chave => pares[chave!] ?? string.Empty);
            return responder(dados);
        }
    }

    [Fact]
    public void ScriptIdempotenteVersionado_DeveEstarSincronizadoComAsMigrations()
    {
        var caminho = Path.GetFullPath("../../../../../migrations/cash-idempotente.sql", AppContext.BaseDirectory);
        Assert.True(File.Exists(caminho));

        var versionado = File.ReadAllText(caminho).Replace("\r\n", "\n", StringComparison.Ordinal);
        var gerado = GeradorScriptMigrations.GerarIdempotente();

        Assert.Equal(gerado, versionado);
    }

    [Fact]
    public async Task FluxoOAuthGoogle_DeveValidarPkceStateAntiOpenRedirectEPreservarEdicaoManualDeNomeAsync()
    {
        const string fotoGoogle = "https://lh3.googleusercontent.com/a/ACg8ocKfoto-ana=s96-c";
        using var contexto = new ContextoHttpDeTeste();
        var sessaoWeb = new SessaoWebStub(contexto.CookieOpaco);
        using var supabaseStub = new OAuthSupabaseStub(() => GerarJwtComNome(contexto, "Ana Google", fotoGoogle));

        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", OrigemWeb);
            builder.UseSetting("Auth:GoogleHabilitado", "true");
            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton<ISessaoWebService>(sessaoWeb);
                servicos.AddHttpClient(nameof(SupabaseAuthProvider))
                    .ConfigurePrimaryHttpMessageHandler(() => supabaseStub);
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });

        // Sem proxy -> 403
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync("/auth/google")).StatusCode);

        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);

        // Config pública expõe googleHabilitado sem segredos
        var configResp = await cliente.GetAsync("/auth/config");
        Assert.Equal(HttpStatusCode.OK, configResp.StatusCode);
        var configJson = await configResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(configJson.GetProperty("googleHabilitado").GetBoolean());
        Assert.Equal(JsonValueKind.Null, configJson.GetProperty("turnstileSiteKey").ValueKind);

        // Início OAuth com retorno malicioso -> previne open redirect e emite cookie __Host-cash-oauth
        var inicio = await cliente.GetAsync("/auth/google?retorno=https://evil.invalid/roubo");
        Assert.Equal(HttpStatusCode.Redirect, inicio.StatusCode);

        var location = inicio.Headers.Location!;
        Assert.Equal("auth.example.invalid", location.Host);
        var queryAuth = HttpUtility.ParseQueryString(location.Query);
        Assert.Equal("google", queryAuth["provider"]);
        Assert.Equal("S256", queryAuth["code_challenge_method"]);
        Assert.False(string.IsNullOrWhiteSpace(queryAuth["code_challenge"]));

        var redirectTo = new Uri(queryAuth["redirect_to"]!);
        var state = HttpUtility.ParseQueryString(redirectTo.Query)["fluxo"];
        Assert.False(string.IsNullOrWhiteSpace(state));

        var cookieOAuthHeader = inicio.Headers
            .GetValues("Set-Cookie")
            .Single(v => v.StartsWith($"{PoliticaDeEntrada.CookieOAuth}=", StringComparison.Ordinal));
        var cookieOAuthMinusculo = cookieOAuthHeader.ToLowerInvariant();
        Assert.Contains("httponly", cookieOAuthMinusculo);
        Assert.Contains("secure", cookieOAuthMinusculo);
        Assert.Contains("samesite=lax", cookieOAuthMinusculo);

        // Cancelamento no Google -> redireciona para /entrar?erroOAuth=cancelado
        var cancelado = await cliente.GetAsync("/auth/google/callback?error=access_denied");
        Assert.Equal(HttpStatusCode.Redirect, cancelado.StatusCode);
        Assert.Equal("/entrar?erroOAuth=cancelado", cancelado.Headers.Location?.ToString());

        // State inválido -> rejeitado com sessao_expirada
        using var reqStateInvalido = new HttpRequestMessage(
            HttpMethod.Get,
            "/auth/google/callback?code=codigo-1&fluxo=state-invalido");
        reqStateInvalido.Headers.Add("Cookie", cookieOAuthHeader.Split(';')[0]);
        var stateInvalido = await cliente.SendAsync(reqStateInvalido);
        Assert.Equal(HttpStatusCode.Redirect, stateInvalido.StatusCode);
        Assert.Equal("/entrar?erroOAuth=sessao_expirada", stateInvalido.Headers.Location?.ToString());

        // Callback válido -> troca PKCE, sincroniza nome inicial, abre sessão e redireciona para /dashboard (não evil.invalid)
        using var reqCallback = new HttpRequestMessage(
            HttpMethod.Get,
            $"/auth/google/callback?code=codigo-valido&fluxo={Uri.EscapeDataString(state!)}");
        reqCallback.Headers.Add("Cookie", cookieOAuthHeader.Split(';')[0]);
        var callback = await cliente.SendAsync(reqCallback);
        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        Assert.Equal("/dashboard", callback.Headers.Location?.ToString());
        Assert.Equal("codigo-valido", supabaseStub.UltimoAuthCode);
        Assert.False(string.IsNullOrWhiteSpace(supabaseStub.UltimoCodeVerifier));
        Assert.Contains(
            callback.Headers.GetValues("Set-Cookie"),
            v => v.StartsWith($"{PoliticaDeEntrada.CookieSessao}=", StringComparison.Ordinal));

        // Verifica nome e foto iniciais em /api/sessao/ usando o cookie HttpOnly emitido no callback
        var sessaoInicialResp = await cliente.GetAsync("/api/sessao/");
        Assert.Equal(HttpStatusCode.OK, sessaoInicialResp.StatusCode);
        var sessaoInicial = await sessaoInicialResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Ana Google", sessaoInicial.GetProperty("nome").GetString());
        Assert.Equal(fotoGoogle, sessaoInicial.GetProperty("fotoUrl").GetString());
        var antiforgery = sessaoInicial.GetProperty("antiforgery").GetString()!;

        // Edição manual sem CSRF -> 403
        Assert.Equal(
            HttpStatusCode.Forbidden,
            (await cliente.PutAsJsonAsync("/api/sessao/perfil", new {
                nome = "Aninha"
            })).StatusCode);

        // Edição manual com nome inválido (< 2 chars) -> 400
        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", antiforgery);
        Assert.Equal(
            HttpStatusCode.BadRequest,
            (await cliente.PutAsJsonAsync("/api/sessao/perfil", new {
                nome = "A"
            })).StatusCode);

        // Edição manual válida -> 200, persiste "Aninha" e preserva foto atual
        var edicao = await cliente.PutAsJsonAsync("/api/sessao/perfil", new {
            nome = "  Aninha  "
        });
        Assert.Equal(HttpStatusCode.OK, edicao.StatusCode);
        var edicaoJson = await edicao.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Aninha", edicaoJson.GetProperty("nome").GetString());
        Assert.Equal(fotoGoogle, edicaoJson.GetProperty("fotoUrl").GetString());

        // Remoção manual da foto -> 200, limpa fotoUrl e preserva o nome "Aninha"
        var remocaoFoto = await cliente.PutAsJsonAsync("/api/sessao/perfil", new {
            removerFoto = true
        });
        Assert.Equal(HttpStatusCode.OK, remocaoFoto.StatusCode);
        var remocaoFotoJson = await remocaoFoto.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Aninha", remocaoFotoJson.GetProperty("nome").GetString());
        Assert.Equal(JsonValueKind.Null, remocaoFotoJson.GetProperty("fotoUrl").ValueKind);

        // Novo login Google NÃO sobrescreve a edição manual "Aninha" nem reimporta a foto removida
        using var clienteNovo = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        clienteNovo.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        var inicio2 = await clienteNovo.GetAsync("/auth/google");
        var redirectTo2 = new Uri(HttpUtility.ParseQueryString(inicio2.Headers.Location!.Query)["redirect_to"]!);
        var state2 = HttpUtility.ParseQueryString(redirectTo2.Query)["fluxo"]!;
        var cookieOAuth2 = inicio2.Headers
            .GetValues("Set-Cookie")
            .Single(v => v.StartsWith($"{PoliticaDeEntrada.CookieOAuth}=", StringComparison.Ordinal));
        using var reqCallback2 = new HttpRequestMessage(
            HttpMethod.Get,
            $"/auth/google/callback?code=codigo-2&fluxo={Uri.EscapeDataString(state2)}");
        reqCallback2.Headers.Add("Cookie", cookieOAuth2.Split(';')[0]);
        Assert.Equal(HttpStatusCode.Redirect, (await clienteNovo.SendAsync(reqCallback2)).StatusCode);

        var sessaoPosGoogle = await (await cliente.GetAsync("/api/sessao/")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Aninha", sessaoPosGoogle.GetProperty("nome").GetString());
        Assert.Equal(JsonValueKind.Null, sessaoPosGoogle.GetProperty("fotoUrl").ValueKind);
    }

    [Fact]
    public async Task UploadFotoPersonalizada_DeveSalvarValidarPreservarNomeENaoSerSobrescritaPorLoginGoogleAsync()
    {
        const string fotoGoogle = "https://lh3.googleusercontent.com/a/ACg8ocKfoto-google=s96-c";
        var fotoPersonalizada = "data:image/webp;base64," + Convert.ToBase64String([
            (byte)'R', (byte)'I', (byte)'F', (byte)'F',
            0x24, 0x00, 0x00, 0x00,
            (byte)'W', (byte)'E', (byte)'B', (byte)'P',
            (byte)'V', (byte)'P', (byte)'8', (byte)' '
        ]);

        using var contexto = new ContextoHttpDeTeste();
        var sessaoWeb = new SessaoWebStub(contexto.CookieOpaco);
        using var supabaseStub = new OAuthSupabaseStub(() => GerarJwtComNome(contexto, "Bruno Conta", fotoGoogle));

        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", OrigemWeb);
            builder.UseSetting("Auth:GoogleHabilitado", "true");
            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton<ISessaoWebService>(sessaoWeb);
                servicos.AddHttpClient(nameof(SupabaseAuthProvider))
                    .ConfigurePrimaryHttpMessageHandler(() => supabaseStub);
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);

        // Login com e-mail e senha (sem foto inicial)
        await AtualizarCsrfAsync(cliente);
        var loginResp = await cliente.PostAsJsonAsync("/auth/entrar", new {
            email = "bruno@example.invalid",
            senha = "senha-correta-longa"
        });
        Assert.Equal(HttpStatusCode.NoContent, loginResp.StatusCode);

        var sessaoInicial = await (await cliente.GetAsync("/api/sessao/")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Bruno Conta", sessaoInicial.GetProperty("nome").GetString());
        Assert.Equal(JsonValueKind.Null, sessaoInicial.GetProperty("fotoUrl").ValueKind);
        var antiforgery = sessaoInicial.GetProperty("antiforgery").GetString()!;
        cliente.DefaultRequestHeaders.Remove("X-XSRF-TOKEN");
        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", antiforgery);

        // Payload inválido (magic bytes falsos / SVG) -> 400 foto_invalida
        var payloadInvalido = "data:image/webp;base64," + Convert.ToBase64String(Encoding.UTF8.GetBytes("nao-webp"));
        var respostaInvalida = await cliente.PutAsJsonAsync("/api/sessao/perfil", new {
            fotoUrl = payloadInvalido
        });
        Assert.Equal(HttpStatusCode.BadRequest, respostaInvalida.StatusCode);
        var erroInvalido = await respostaInvalida.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("foto_invalida", erroInvalido.GetProperty("codigo").GetString());

        // Upload de foto válida sem enviar nome -> 200, salva foto e preserva "Bruno Conta"
        var uploadResp = await cliente.PutAsJsonAsync("/api/sessao/perfil", new {
            fotoUrl = fotoPersonalizada
        });
        Assert.Equal(HttpStatusCode.OK, uploadResp.StatusCode);
        var uploadJson = await uploadResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Bruno Conta", uploadJson.GetProperty("nome").GetString());
        Assert.Equal(fotoPersonalizada, uploadJson.GetProperty("fotoUrl").GetString());

        // GET /api/sessao/ retorna a foto personalizada
        var sessaoComFoto = await (await cliente.GetAsync("/api/sessao/")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Bruno Conta", sessaoComFoto.GetProperty("nome").GetString());
        Assert.Equal(fotoPersonalizada, sessaoComFoto.GetProperty("fotoUrl").GetString());

        // Login Google futuro NÃO sobrescreve a foto enviada manualmente
        using var clienteGoogle = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        clienteGoogle.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        var inicioGoogle = await clienteGoogle.GetAsync("/auth/google");
        var redirectTo = new Uri(HttpUtility.ParseQueryString(inicioGoogle.Headers.Location!.Query)["redirect_to"]!);
        var state = HttpUtility.ParseQueryString(redirectTo.Query)["fluxo"]!;
        var cookieOAuth = inicioGoogle.Headers
            .GetValues("Set-Cookie")
            .Single(v => v.StartsWith($"{PoliticaDeEntrada.CookieOAuth}=", StringComparison.Ordinal));
        using var reqCallback = new HttpRequestMessage(
            HttpMethod.Get,
            $"/auth/google/callback?code=codigo-google&fluxo={Uri.EscapeDataString(state)}");
        reqCallback.Headers.Add("Cookie", cookieOAuth.Split(';')[0]);
        Assert.Equal(HttpStatusCode.Redirect, (await clienteGoogle.SendAsync(reqCallback)).StatusCode);

        var sessaoPosGoogle = await (await cliente.GetAsync("/api/sessao/")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Bruno Conta", sessaoPosGoogle.GetProperty("nome").GetString());
        Assert.Equal(fotoPersonalizada, sessaoPosGoogle.GetProperty("fotoUrl").GetString());
    }

    [Fact]
    public async Task FluxoOAuthGoogleDireto_DeveRedirecionarParaGoogleTrocarCodigoValidarNonceEAbrirSessaoAsync()
    {
        const string origemProducao = "https://csharpcash.com.br";
        const string idTokenSintetico = "id-token-google-sintetico";

        using var contexto = new ContextoHttpDeTeste();
        var sessaoWeb = new SessaoWebStub(contexto.CookieOpaco);
        var googleClientStub = new GoogleOAuthClientStub(idTokenSintetico);
        using var supabaseStub = new OAuthSupabaseStub(() => GerarJwtComNome(contexto, "Carla Google Direto"));

        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", origemProducao);
            builder.UseSetting("Auth:GoogleHabilitado", "true");
            builder.UseSetting("Auth:GoogleClientId", "google-client-id-teste");
            builder.UseSetting("Auth:GoogleClientSecret", "google-client-secret-teste");
            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton<ISessaoWebService>(sessaoWeb);
                servicos.AddSingleton<IGoogleOAuthClient>(googleClientStub);
                servicos.AddHttpClient(nameof(SupabaseAuthProvider))
                    .ConfigurePrimaryHttpMessageHandler(() => supabaseStub);
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);

        var inicio = await cliente.GetAsync("/auth/google?retorno=/planejamento");
        Assert.Equal(HttpStatusCode.Redirect, inicio.StatusCode);

        var location = inicio.Headers.Location!;
        Assert.Equal("https", location.Scheme);
        Assert.Equal("accounts.google.com", location.Host);
        Assert.Equal("/o/oauth2/v2/auth", location.AbsolutePath);

        var query = HttpUtility.ParseQueryString(location.Query);
        Assert.Equal("google-client-id-teste", query["client_id"]);
        Assert.Equal($"{origemProducao}/auth/google/callback", query["redirect_uri"]);
        Assert.Equal("code", query["response_type"]);
        Assert.Equal("openid email profile", query["scope"]);
        Assert.Equal("S256", query["code_challenge_method"]);
        Assert.Equal("select_account", query["prompt"]);

        var state = query["state"];
        var codeChallenge = query["code_challenge"];
        var nonceHash = query["nonce"];
        Assert.False(string.IsNullOrWhiteSpace(state));
        Assert.False(string.IsNullOrWhiteSpace(codeChallenge));
        Assert.NotNull(nonceHash);
        Assert.Equal(64, nonceHash.Length);
        Assert.Matches("^[0-9a-f]{64}$", nonceHash);

        var cookieOAuthHeader = inicio.Headers
            .GetValues("Set-Cookie")
            .Single(v => v.StartsWith($"{PoliticaDeEntrada.CookieOAuth}=", StringComparison.Ordinal));

        using var reqCallback = new HttpRequestMessage(
            HttpMethod.Get,
            $"/auth/google/callback?code=codigo-google-direto&state={Uri.EscapeDataString(state!)}");
        reqCallback.Headers.Add("Cookie", cookieOAuthHeader.Split(';')[0]);

        var callback = await cliente.SendAsync(reqCallback);
        Assert.Equal(HttpStatusCode.Redirect, callback.StatusCode);
        Assert.Equal("/planejamento", callback.Headers.Location?.ToString());

        Assert.Equal(1, googleClientStub.TotalChamadas);
        Assert.Equal("codigo-google-direto", googleClientStub.UltimoCodigo);
        Assert.Equal($"{origemProducao}/auth/google/callback", googleClientStub.UltimaRedirectUri);
        Assert.False(string.IsNullOrWhiteSpace(googleClientStub.UltimoVerificadorPkce));

        var desafioCalculado = Convert.ToBase64String(
                SHA256.HashData(Encoding.ASCII.GetBytes(googleClientStub.UltimoVerificadorPkce!)))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
        Assert.Equal(codeChallenge, desafioCalculado);

        Assert.Equal("google", supabaseStub.UltimoProviderIdToken);
        Assert.Equal(idTokenSintetico, supabaseStub.UltimoIdToken);
        Assert.False(string.IsNullOrWhiteSpace(supabaseStub.UltimoNonce));
        var nonceHashCalculado = Convert.ToHexStringLower(
            SHA256.HashData(Encoding.UTF8.GetBytes(supabaseStub.UltimoNonce!)));
        Assert.Equal(nonceHash, nonceHashCalculado);

        Assert.Contains(
            callback.Headers.GetValues("Set-Cookie"),
            v => v.StartsWith($"{PoliticaDeEntrada.CookieSessao}=", StringComparison.Ordinal));

        var sessaoResp = await cliente.GetAsync("/api/sessao/");
        Assert.Equal(HttpStatusCode.OK, sessaoResp.StatusCode);
        var sessaoJson = await sessaoResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Carla Google Direto", sessaoJson.GetProperty("nome").GetString());
    }

    [Fact]
    public async Task FluxoOAuthGoogleDireto_QuandoStateDivergenteOuFalhaNaTroca_DeveRedirecionarComErroSemCriarSessaoAsync()
    {
        const string origemProducao = "https://csharpcash.com.br";

        using var contexto = new ContextoHttpDeTeste();
        var sessaoWeb = new SessaoWebStub(contexto.CookieOpaco);
        var googleClientFalha = new GoogleOAuthClientStub(idTokenRetorno: null);
        using var supabaseStub = new OAuthSupabaseStub(() => GerarJwtComNome(contexto, "Nunca Criado"));

        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", origemProducao);
            builder.UseSetting("Auth:GoogleHabilitado", "true");
            builder.UseSetting("Auth:GoogleClientId", "google-client-id-teste");
            builder.UseSetting("Auth:GoogleClientSecret", "google-client-secret-teste");
            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton<ISessaoWebService>(sessaoWeb);
                servicos.AddSingleton<IGoogleOAuthClient>(googleClientFalha);
                servicos.AddHttpClient(nameof(SupabaseAuthProvider))
                    .ConfigurePrimaryHttpMessageHandler(() => supabaseStub);
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);

        var inicio = await cliente.GetAsync("/auth/google");
        Assert.Equal(HttpStatusCode.Redirect, inicio.StatusCode);

        var state = HttpUtility.ParseQueryString(inicio.Headers.Location!.Query)["state"]!;
        var cookieOAuth = inicio.Headers
            .GetValues("Set-Cookie")
            .Single(v => v.StartsWith($"{PoliticaDeEntrada.CookieOAuth}=", StringComparison.Ordinal))
            .Split(';')[0];

        // State divergente -> sessao_expirada, sem chamar Google nem abrir sessão
        using var reqStateInvalido = new HttpRequestMessage(
            HttpMethod.Get,
            "/auth/google/callback?code=codigo-1&state=state-divergente");
        reqStateInvalido.Headers.Add("Cookie", cookieOAuth);

        var respStateInvalido = await cliente.SendAsync(reqStateInvalido);
        Assert.Equal(HttpStatusCode.Redirect, respStateInvalido.StatusCode);
        Assert.Equal("/entrar?erroOAuth=sessao_expirada", respStateInvalido.Headers.Location?.ToString());
        Assert.Equal(0, googleClientFalha.TotalChamadas);
        Assert.Null(sessaoWeb.UltimaReferencia);
        Assert.DoesNotContain(
            respStateInvalido.Headers.TryGetValues("Set-Cookie", out var cookiesInvalidos) ? cookiesInvalidos : [],
            v => v.StartsWith($"{PoliticaDeEntrada.CookieSessao}=", StringComparison.Ordinal));

        // Falha na troca do código no Google -> erroOAuth=falha, sem abrir sessão
        using var reqFalhaTroca = new HttpRequestMessage(
            HttpMethod.Get,
            $"/auth/google/callback?code=codigo-falho&state={Uri.EscapeDataString(state)}");
        reqFalhaTroca.Headers.Add("Cookie", cookieOAuth);

        var respFalhaTroca = await cliente.SendAsync(reqFalhaTroca);
        Assert.Equal(HttpStatusCode.Redirect, respFalhaTroca.StatusCode);
        Assert.Equal("/entrar?erroOAuth=falha", respFalhaTroca.Headers.Location?.ToString());
        Assert.Equal(1, googleClientFalha.TotalChamadas);
        Assert.Null(sessaoWeb.UltimaReferencia);
        Assert.DoesNotContain(
            respFalhaTroca.Headers.TryGetValues("Set-Cookie", out var cookiesFalha) ? cookiesFalha : [],
            v => v.StartsWith($"{PoliticaDeEntrada.CookieSessao}=", StringComparison.Ordinal));
    }

    [Fact]
    public async Task GoogleOAuthClient_DeveTrocarCodigoPorIdTokenEFalharFechadoSemConfiguracaoOuErroHttpAsync()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> {
                ["Auth:GoogleClientId"] = "client-id-123",
                ["Auth:GoogleClientSecret"] = "client-secret-456"
            })
            .Build();

        Dictionary<string, string>? formularioRecebido = null;
        using var stubOk = new TurnstileHttpStub(dados =>
        {
            formularioRecebido = dados;
            return new HttpResponseMessage(HttpStatusCode.OK) {
                Content = JsonContent.Create(new { id_token = "jwt-google-ok" })
            };
        });

        var clientOk = new GoogleOAuthClient(new HttpClient(stubOk), config);
        var idToken = await clientOk.TrocarCodigoPorIdTokenAsync(
            "code-xyz",
            "verifier-abc",
            "https://csharpcash.com.br/auth/google/callback",
            CancellationToken.None);

        Assert.Equal("jwt-google-ok", idToken);
        Assert.NotNull(formularioRecebido);
        Assert.Equal("code-xyz", formularioRecebido["code"]);
        Assert.Equal("client-id-123", formularioRecebido["client_id"]);
        Assert.Equal("client-secret-456", formularioRecebido["client_secret"]);
        Assert.Equal("https://csharpcash.com.br/auth/google/callback", formularioRecebido["redirect_uri"]);
        Assert.Equal("authorization_code", formularioRecebido["grant_type"]);
        Assert.Equal("verifier-abc", formularioRecebido["code_verifier"]);

        using var stubErro = new TurnstileHttpStub(_ => new HttpResponseMessage(HttpStatusCode.BadRequest));
        var clientErro = new GoogleOAuthClient(new HttpClient(stubErro), config);
        Assert.Null(await clientErro.TrocarCodigoPorIdTokenAsync(
            "code-xyz",
            "verifier-abc",
            "https://csharpcash.com.br/auth/google/callback",
            CancellationToken.None));

        var configSemSecret = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> {
                ["Auth:GoogleClientId"] = "client-id-123"
            })
            .Build();
        var clientSemSecret = new GoogleOAuthClient(new HttpClient(stubOk), configSemSecret);
        Assert.Null(await clientSemSecret.TrocarCodigoPorIdTokenAsync(
            "code-xyz",
            "verifier-abc",
            "https://csharpcash.com.br/auth/google/callback",
            CancellationToken.None));
    }

    [Fact]
    public async Task CaptchaAdaptativo_DeveDispensarNaPrimeiraTentativaExigirAposDuasFalhasELimparNoSucessoAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        var sessaoWeb = new SessaoWebStub();
        using var supabaseStub = new OAuthSupabaseStub(() => contexto.GerarTokenBearer());
        using var turnstileStub = new TurnstileHttpStub(dados =>
        {
            var tokenValido = dados.GetValueOrDefault("response") == "token-turnstile-valido";
            return new HttpResponseMessage(HttpStatusCode.OK) {
                Content = JsonContent.Create(new {
                    success = tokenValido,
                    action = "login",
                    hostname = "homologacao.cash.invalid"
                })
            };
        });

        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", OrigemWeb);
            builder.UseSetting("Turnstile:SiteKey", "0x4AAAAAAA-teste");
            builder.UseSetting("Turnstile:SecretKey", "segredo-turnstile-teste");
            builder.UseSetting("Turnstile:TentativasAntesDoDesafio", "2");
            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton<ISessaoWebService>(sessaoWeb);
                servicos.AddHttpClient(nameof(SupabaseAuthProvider))
                    .ConfigurePrimaryHttpMessageHandler(() => supabaseStub);
                servicos.AddHttpClient<ITurnstileValidator, CloudflareTurnstileValidator>()
                    .ConfigurePrimaryHttpMessageHandler(() => turnstileStub);
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoIpCliente, "203.0.113.10");

        // Config expõe SiteKey pública
        var config = await (await cliente.GetAsync("/auth/config")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("0x4AAAAAAA-teste", config.GetProperty("turnstileSiteKey").GetString());

        await AtualizarCsrfAsync(cliente);

        // 1ª falha: sem CAPTCHA obrigatório
        var tentativa1 = await cliente.PostAsJsonAsync("/auth/entrar", new {
            email = "usuario@example.invalid",
            senha = "errada-1"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, tentativa1.StatusCode);
        Assert.False((await tentativa1.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("captchaObrigatorio").GetBoolean());
        Assert.Equal(0, turnstileStub.TotalChamadas);

        // 2ª falha: sinaliza captchaObrigatorio: true para a próxima tentativa
        var tentativa2 = await cliente.PostAsJsonAsync("/auth/entrar", new {
            email = "usuario@example.invalid",
            senha = "errada-2"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, tentativa2.StatusCode);
        Assert.True((await tentativa2.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("captchaObrigatorio").GetBoolean());

        // 3ª tentativa sem token: recusada com 400 captcha_obrigatorio sem chamar siteverify
        var semToken = await cliente.PostAsJsonAsync("/auth/entrar", new {
            email = "usuario@example.invalid",
            senha = "senha-correta-longa"
        });
        Assert.Equal(HttpStatusCode.BadRequest, semToken.StatusCode);
        var corpoSemToken = await semToken.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("captcha_obrigatorio", corpoSemToken.GetProperty("codigo").GetString());
        Assert.True(corpoSemToken.GetProperty("captchaObrigatorio").GetBoolean());

        // 3ª tentativa com token inválido: chama siteverify e recusa com 400 captcha_invalido
        var tokenInvalido = await cliente.PostAsJsonAsync("/auth/entrar", new {
            email = "usuario@example.invalid",
            senha = "senha-correta-longa",
            captchaToken = "token-invalido"
        });
        Assert.Equal(HttpStatusCode.BadRequest, tokenInvalido.StatusCode);
        Assert.Equal("captcha_invalido", (await tokenInvalido.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("codigo").GetString());
        Assert.Equal(1, turnstileStub.TotalChamadas);

        // 3ª tentativa com token válido + senha correta: 204 No Content e limpa contador
        var sucesso = await cliente.PostAsJsonAsync("/auth/entrar", new {
            email = "usuario@example.invalid",
            senha = "senha-correta-longa",
            captchaToken = "token-turnstile-valido"
        });
        Assert.Equal(HttpStatusCode.NoContent, sucesso.StatusCode);
        Assert.Equal(2, turnstileStub.TotalChamadas);

        // Nova falha após sucesso começa do zero (captchaObrigatorio: false)
        using var clienteAposSucesso = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });
        clienteAposSucesso.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        await AtualizarCsrfAsync(clienteAposSucesso);

        var novaFalha = await clienteAposSucesso.PostAsJsonAsync("/auth/entrar", new {
            email = "usuario@example.invalid",
            senha = "errada-novamente"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, novaFalha.StatusCode);
        Assert.False((await novaFalha.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("captchaObrigatorio").GetBoolean());
    }

    [Fact]
    public async Task TurnstileValidator_DeveFalharFechadoEmErroHttpHostnameOuActionDivergenteAsync()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> {
                ["Turnstile:SiteKey"] = "site-teste",
                ["Turnstile:SecretKey"] = "segredo-teste",
                ["Auth:OrigemWeb"] = OrigemWeb
            })
            .Build();

        using var stub500 = new TurnstileHttpStub(_ => new HttpResponseMessage(HttpStatusCode.InternalServerError));
        var validador500 = new CloudflareTurnstileValidator(new HttpClient(stub500), config);
        Assert.False(await validador500.ValidarAsync("token", "203.0.113.1", "login", CancellationToken.None));

        using var stubHostErrado = new TurnstileHttpStub(_ => new HttpResponseMessage(HttpStatusCode.OK) {
            Content = JsonContent.Create(new { success = true, action = "login", hostname = "outro.invalid" })
        });
        var validadorHost = new CloudflareTurnstileValidator(new HttpClient(stubHostErrado), config);
        Assert.False(await validadorHost.ValidarAsync("token", "203.0.113.1", "login", CancellationToken.None));

        using var stubAcaoErrada = new TurnstileHttpStub(_ => new HttpResponseMessage(HttpStatusCode.OK) {
            Content = JsonContent.Create(new { success = true, action = "signup", hostname = "homologacao.cash.invalid" })
        });
        var validadorAcao = new CloudflareTurnstileValidator(new HttpClient(stubAcaoErrada), config);
        Assert.False(await validadorAcao.ValidarAsync("token", "203.0.113.1", "login", CancellationToken.None));
    }

    private static string GerarJwtComNome(ContextoHttpDeTeste contexto, string nome, string? fotoUrl = null)
    {
        var emissao = DateTime.UtcNow;
        var metadados = fotoUrl is null
            ? JsonSerializer.Serialize(new {
                full_name = nome
            })
            : JsonSerializer.Serialize(new {
                full_name = nome,
                avatar_url = fotoUrl
            });

        return new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor {
            Issuer = ContextoHttpDeTeste.EmissorPadrao,
            Audience = "authenticated",
            IssuedAt = emissao,
            Expires = emissao.AddMinutes(5),
            NotBefore = emissao.AddMinutes(-1),
            SigningCredentials = new SigningCredentials(contexto.ChaveAssinatura, SecurityAlgorithms.RsaSha256),
            Claims = new Dictionary<string, object> {
                ["sub"] = contexto.Pessoa.Usuario.ToString(),
                ["session_id"] = contexto.Pessoa.Sessao.ToString(),
                ["user_metadata"] = metadados
            }
        });
    }

    private static async Task AtualizarCsrfAsync(HttpClient cliente)
    {
        var resposta = await cliente.GetAsync("/auth/csrf");
        Assert.Equal(HttpStatusCode.NoContent, resposta.StatusCode);

        var cookieCsrf = resposta.Headers
            .GetValues("Set-Cookie")
            .Single(valor => valor.StartsWith("XSRF-TOKEN=", StringComparison.Ordinal));
        var token = cookieCsrf.Split(';')[0].Split('=')[1];

        cliente.DefaultRequestHeaders.Remove("X-XSRF-TOKEN");
        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", token);
    }
}
