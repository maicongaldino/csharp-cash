using Cash.Api.Configurations;
using Cash.Api.Endpoints;
using Cash.Api.Hubs;
using Cash.Api.Middleware;
using Cash.Infrastructure.Configurations;
using Microsoft.AspNetCore.Http.Connections;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

builder.ConfigurarLogs();
builder.ConfigurarProtecaoDeDados();
builder.Services.AddCashInfrastructure(
    () => builder.Configuration.GetConnectionString("Cash")
        ?? throw new InvalidOperationException("Banco não configurado."),
    builder.Configuration.GetValue<bool>("Outbox:Ativa"));
builder.RegistrarCasosDeUso();
builder.RegistrarTempoReal();
builder.ConfigurarAutenticacao();

var app = builder.Build();

app.UseEntrada(InfrastructureConfiguration.EhFalhaDeBanco);
app.UseAuthentication();
app.UseAuthorization();

app.MapHealthChecks("/health").AllowAnonymous();
app.MapOpenApi();
app.MapSessao();
app.MapFinanceiro();
app.MapHub<AvisosHub>(AvisosHub.Caminho, opcoes =>
{
    opcoes.CloseOnAuthenticationExpiration = true;
    opcoes.Transports = HttpTransportType.WebSockets;
}).RequireAuthorization();
app.MapAutenticacao();

app.Run();

/// <summary>Ponto de entrada público exposto para hospedagem de testes de integração via WebApplicationFactory.</summary>
public partial class Program;
