using Cash.Api.Configuracao;
using Cash.Api.Endpoints;
using Cash.Api.Middleware;
using Cash.Api.TempoReal;
using Cash.Infrastructure;
using Microsoft.AspNetCore.Http.Connections;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

builder.ConfigurarLogs();
builder.ConfigurarProtecaoDeDados();
builder.Services.RegistrarInfraestrutura(
    () => builder.Configuration.GetConnectionString("Cash")
        ?? throw new InvalidOperationException("Banco não configurado."),
    builder.Configuration.GetValue<bool>("Outbox:Ativa"));
builder.RegistrarCasosDeUso();
builder.RegistrarTempoReal();
builder.ConfigurarAutenticacao();

var app = builder.Build();

app.UsarProtecaoDeEntrada(DependenciasInfraestrutura.EhFalhaDeBanco);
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
