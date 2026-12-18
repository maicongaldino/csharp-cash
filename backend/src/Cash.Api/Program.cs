using Cash.Api.Endpoints;
using Cash.Api;
using Cash.Application;
using Cash.Infrastructure;
using Npgsql;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authentication;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Logging.AddSimpleConsole();
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.None);
builder.Logging.AddFilter("Microsoft.IdentityModel", LogLevel.None);
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();
builder.Services.AddAntiforgery(o => o.HeaderName = "X-Cash-CSRF");
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(builder.Configuration.GetConnectionString("Cash")
    ?? throw new InvalidOperationException("Banco não configurado")));
builder.Services.AddScoped<ISessoes, Sessoes>();
builder.Services.AddAuthorization(o => o.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
builder.Services.AddAuthentication("Entrada")
    .AddPolicyScheme("Entrada", null, o => o.ForwardDefaultSelector = c => Entrada.Esquema(c.Request))
    .AddScheme<AuthenticationSchemeOptions, SessaoWeb>("Web", null)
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
        if (id is null || await c.HttpContext.RequestServices.GetRequiredService<ISessoes>()
            .ConsultarAsync(id, null, c.HttpContext.RequestAborted) is null) c.Fail("Sessão inválida");
      };
    });

var app = builder.Build();
app.Use(async (context, next) =>
{
  context.Response.Headers.CacheControl = "no-store";
  if (Entrada.Ambigua(context.Request)) { context.Response.StatusCode = 401; return; }
  try { await next(); }
  catch (NpgsqlException) when (!context.Response.HasStarted) { context.Response.StatusCode = 503; }
});
app.UseAuthentication();
app.UseAuthorization();
app.MapHealthChecks("/health").AllowAnonymous();
app.MapOpenApi();
app.MapSessao();
app.Run();
