using Cash.Api.Authentication;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.IdentityModel.Tokens;

namespace Cash.Api.Configurations;

/// <summary>
/// Configura autenticação híbrida (Web cookie opaco + Bearer JWT), antiforgery, autorização padrão e cliente do provedor de identidade.
/// </summary>
internal static class AutenticacaoConfiguration
{
    private static readonly TimeSpan TimeoutProvedorIdentidade = TimeSpan.FromSeconds(10);
    private static readonly string[] AlgoritmosJwtPermitidos = ["ES256", "RS256"];

    /// <summary>Registra serviços de autenticação, antifalsificação e autorização obrigatória por padrão.</summary>
    internal static void ConfigurarAutenticacao(this WebApplicationBuilder builder)
    {
        builder.Services.AddSingleton<ICredencialProtector, DataProtectionCredencialProtector>();

        builder.Services.AddSingleton<LimiteCodigo>();
        builder.Services.AddSingleton<ControleTentativasLogin>();
        builder.Services.AddTransient<IIdentidadeProvider>(sp => sp.GetRequiredService<SupabaseAuthProvider>());
        builder.Services.AddTransient<IContaProvider>(sp => sp.GetRequiredService<SupabaseAuthProvider>());
        builder.Services
            .AddHttpClient<SupabaseAuthProvider>(http => http.Timeout = TimeoutProvedorIdentidade)
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler {
                AllowAutoRedirect = false,
                UseCookies = false
            });
        builder.Services
            .AddHttpClient<IGoogleOAuthClient, GoogleOAuthClient>(http => http.Timeout = TimeoutProvedorIdentidade)
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler {
                AllowAutoRedirect = false,
                UseCookies = false
            });
        builder.Services
            .AddHttpClient<ITurnstileValidator, CloudflareTurnstileValidator>(http => http.Timeout = TimeSpan.FromSeconds(5))
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler {
                AllowAutoRedirect = false,
                UseCookies = false
            });

        builder.Services.AddAntiforgery(opcoes =>
        {
            opcoes.HeaderName = "X-XSRF-TOKEN";
            opcoes.Cookie.SecurePolicy = CookieSecurePolicy.Always;
        });

        builder.Services.AddAuthorization(opcoes =>
            opcoes.FallbackPolicy = new AuthorizationPolicyBuilder()
                .RequireAuthenticatedUser()
                .Build());

        builder.Services
            .AddAuthentication(PoliticaDeEntrada.EsquemaEntrada)
            .AddPolicyScheme(
                PoliticaDeEntrada.EsquemaEntrada,
                displayName: null,
                opcoes => opcoes.ForwardDefaultSelector = contexto => PoliticaDeEntrada.Esquema(contexto.Request))
            .AddScheme<AuthenticationSchemeOptions, AutenticacaoWebHandler>(PoliticaDeEntrada.EsquemaWeb, configureOptions: null)
            .AddJwtBearer(
                PoliticaDeEntrada.EsquemaBearer,
                opcoes => ConfigurarJwtBearer(opcoes, builder.Configuration["Auth:Issuer"]));
    }

    private static void ConfigurarJwtBearer(JwtBearerOptions opcoes, string? emissor)
    {
        opcoes.Authority = emissor;
        opcoes.MapInboundClaims = false;
        opcoes.IncludeErrorDetails = false;
        opcoes.TokenValidationParameters = new TokenValidationParameters {
            ValidAudience = "authenticated",
            ValidIssuer = opcoes.Authority,
            ValidateIssuer = true,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero,
            ValidAlgorithms = AlgoritmosJwtPermitidos
        };

        opcoes.Events.OnTokenValidated = ValidarSessaoBearerAsync;
    }

    private static async Task ValidarSessaoBearerAsync(TokenValidatedContext contexto)
    {
        var emissor = contexto.Options.Authority;
        var identidade = Identidade.Criar(
            contexto.Principal?.FindFirst("sub")?.Value,
            contexto.Principal?.FindFirst("session_id")?.Value);

        if (!PoliticaDeEntrada.TokenDoAmbiente(contexto.SecurityToken, emissor) || identidade is null)
        {
            contexto.Fail("Sessão inválida");
            return;
        }

        var sessaoRepository = contexto.HttpContext.RequestServices.GetRequiredService<ISessaoRepository>();
        var confirmada = await sessaoRepository.ConsultarPorBearerAsync(identidade, contexto.HttpContext.RequestAborted);
        if (confirmada is null)
        {
            contexto.Fail("Sessão inválida");
        }
    }
}
