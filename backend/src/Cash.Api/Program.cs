using Cash.Application.Cartoes;
using Cash.Application.GastosFixos;
using Cash.Application.Planejamento;
using Microsoft.AspNetCore.DataProtection;
using System.Security.Cryptography.X509Certificates;
using Cash.Api.Endpoints;
using Cash.Api.TempoReal;
using Cash.Infrastructure.Outbox;
using Cash.Api;
using Cash.Application;
using Cash.Infrastructure;
using Npgsql;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authentication;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

ConfigurarLogs(builder);
ConfigurarProtecao(builder);
RegistrarPersistencia(builder);
RegistrarOperacoes(builder);
RegistrarTempoReal(builder);
ConfigurarAutenticacao(builder);

var app = builder.Build();
ConfigurarEntrada(app);
app.UseAuthentication();
app.UseAuthorization();

app.MapHealthChecks("/health").AllowAnonymous();
app.MapOpenApi();
app.MapSessao();
app.MapFinanceiro();
app.MapHub<Avisos>(Avisos.Caminho, opcoes =>
{
  opcoes.CloseOnAuthenticationExpiration = true;
  opcoes.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.WebSockets;
}).RequireAuthorization();
app.MapAutenticacao();

app.Run();

static void ConfigurarLogs(WebApplicationBuilder builder)
{
  builder.Logging.ClearProviders();
  builder.Logging.AddSimpleConsole();
  builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.None);
  builder.Logging.AddFilter("Microsoft.IdentityModel", LogLevel.None);
  builder.Logging.AddFilter("Npgsql", LogLevel.None);
  builder.Logging.AddFilter("System.Net.Http", LogLevel.None);
}

static void ConfigurarProtecao(WebApplicationBuilder builder)
{
  if (!builder.Environment.IsEnvironment("Testing"))
  {
    var pasta = builder.Configuration["Chaves:Pasta"] ?? throw new InvalidOperationException("Diretório de chaves obrigatório.");
    var certificado = X509Certificate2.CreateFromPemFile(
      builder.Configuration["Chaves:Certificado"] ?? throw new InvalidOperationException("Certificado obrigatório."),
      builder.Configuration["Chaves:Privada"] ?? throw new InvalidOperationException("Chave privada obrigatória."));
    builder.Services.AddDataProtection().SetApplicationName("Cash-" + builder.Environment.EnvironmentName)
      .PersistKeysToFileSystem(new DirectoryInfo(pasta)).ProtectKeysWithCertificate(certificado).UnprotectKeysWithAnyCertificate(certificado);
  }
}

static void RegistrarPersistencia(WebApplicationBuilder builder)
{
  builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(builder.Configuration.GetConnectionString("Cash")
      ?? throw new InvalidOperationException("Banco não configurado")));
  builder.Services.AddScoped<ISessoes, Sessoes>();
  builder.Services.AddSingleton(TimeProvider.System);
  builder.Services.AddScoped<TransacaoDoUsuario>();
  builder.Services.AddScoped<IRegistroLancamento, RegistroLancamento>();
  builder.Services.AddScoped<ConfirmacaoFinanceira>();
  builder.Services.AddScoped<IEscritaCartao, EscritaCartao>();
  builder.Services.AddScoped<IEscritaFixo, EscritaFixo>();
  builder.Services.AddScoped<IEscritaPlano, EscritaPlano>();
  builder.Services.AddScoped<ILeituraFinanceira, LeituraFinanceira>();
}

static void RegistrarOperacoes(WebApplicationBuilder builder)
{
  builder.Services.AddScoped<SalvarCartao>();
  builder.Services.AddScoped<SalvarFixo>();
  builder.Services.AddScoped<SalvarPlano>();
  builder.Services.AddScoped<Cash.Application.Transacoes.Registrar>();
  builder.Services.AddScoped<Cash.Application.GastosFixos.RegistrarPagamento>();
}

static void RegistrarTempoReal(WebApplicationBuilder builder)
{
  builder.Services.AddSignalR();
  builder.Services.AddSingleton<ConexoesAtivas>();
  builder.Services.AddSingleton<SinalDeDespacho>();
  builder.Services.AddScoped<IValidadeSessao, ValidadeSessao>();
  builder.Services.AddScoped<INotificador, NotificadorSignalR>();
  builder.Services.AddScoped<LoteDeAvisos>();
  if (builder.Configuration.GetValue<bool>("Outbox:Ativa"))
    builder.Services.AddHostedService<DespachanteDeAvisos>();
}

static void ConfigurarAutenticacao(WebApplicationBuilder builder)
{
  builder.Services.AddScoped<ISessoesWeb, RegistroSessaoWeb>();
  builder.Services.AddSingleton<IProtecaoCredencial, Protecao>();
  builder.Services.AddHttpClient<IProvedorIdentidade, Provedor>(http => http.Timeout = TimeSpan.FromSeconds(10))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
  builder.Services.AddAntiforgery(o => { o.HeaderName = "X-XSRF-TOKEN"; o.Cookie.SecurePolicy = CookieSecurePolicy.Always; });
  builder.Services.AddAuthorization(o => o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
  builder.Services.AddAuthentication("Entrada")
      .AddPolicyScheme("Entrada", null, o => o.ForwardDefaultSelector = c => Entrada.Esquema(c.Request))
      .AddScheme<AuthenticationSchemeOptions, AutenticadorWeb>("Web", null)
      .AddJwtBearer("Bearer", o =>
      {
        o.Authority = builder.Configuration["Auth:Issuer"];
        o.MapInboundClaims = false;
        o.IncludeErrorDetails = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
          ValidAudience = "authenticated",
          ValidIssuer = o.Authority,
          ValidateIssuer = true,
          ValidateLifetime = true,
          ClockSkew = TimeSpan.Zero,
          ValidAlgorithms = ["ES256", "RS256"]
        };
        o.Events.OnTokenValidated = async c =>
        {
          var id = Identidade.Criar(c.Principal?.FindFirst("sub")?.Value, c.Principal?.FindFirst("session_id")?.Value);
          if (!Entrada.TokenDoAmbiente(c.SecurityToken, o.Authority) ||
             id is null || await c.HttpContext.RequestServices.GetRequiredService<ISessoes>()
              .ConsultarAsync(id, null, c.HttpContext.RequestAborted) is null) c.Fail("Sessão inválida");
        };
      });
}

static void ConfigurarEntrada(WebApplication app)
{
  app.Use(async (context, next) =>
  {
    context.Response.Headers.CacheControl = "no-store";
    if (context.Request.Path.StartsWithSegments(Avisos.Caminho))
    {
      var origem = context.Request.Headers.Origin.ToString();
      if ((context.Request.Headers.ContainsKey("Origin") || Entrada.Esquema(context.Request) == "Web") &&
          (string.IsNullOrEmpty(origem) || origem != app.Configuration["Auth:OrigemWeb"]))
      {
        context.Response.StatusCode = 403;
        return;
      }
    }
    if (Entrada.Ambigua(context.Request)) { context.Response.StatusCode = 401; return; }
    try { await next(); }
    catch (Exception erro) when (!context.Response.HasStarted && erro is NpgsqlException or HttpRequestException or TimeoutException or TaskCanceledException) { context.Response.StatusCode = 503; }
  });
}

public partial class Program;
