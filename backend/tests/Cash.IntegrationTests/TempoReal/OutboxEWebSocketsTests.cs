using System.Collections.Concurrent;
using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Net.Http.Json;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json.Nodes;
using Cash.Api.Authentication;
using Cash.Api.Hubs;
using Cash.Application.Consultas;
using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.TempoReal;
using Cash.Application.Transacoes.UseCases.Registrar;
using Cash.Domain.Entities;
using Cash.Infrastructure.Data;
using Cash.Infrastructure.Repositories;
using Cash.Infrastructure.Services;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Cash.IntegrationTests.TempoReal;

/// <summary>
/// Valida processamento da outbox, métricas, origem WebSocket, entrega seletiva Web/Bearer,
/// encerramento em revogação individual/global entre réplicas e expiração de sessão ou JWT.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class OutboxEWebSocketsTests(BancoDeTestesFixture banco)
{
    private const string OrigemWebPermitida = "https://localhost";
    private const char SeparadorQuadroSignalR = '\u001e';

    private sealed class NotificadorEspiao : INotificacaoTempoRealService
    {
        public List<Aviso> Recebidos { get; } = [];

        public bool Falhar
        {
            get; set;
        }

        public Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken cancellationToken)
        {
            Recebidos.Add(aviso);
            if (Falhar)
            {
                throw new InvalidOperationException("falha simulada");
            }

            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task Outbox_DeveReservarRetentarEmFalhaEContabilizarMetricasAsync()
    {
        var medidasRegistradas = new ConcurrentDictionary<string, int>();
        using var observador = new MeterListener();
        observador.InstrumentPublished = (instrumento, listener) =>
        {
            if (instrumento.Meter.Name == "Cash.Outbox")
            {
                listener.EnableMeasurementEvents(instrumento);
            }
        };
        observador.SetMeasurementEventCallback<double>((instrumento, _, _, _) => medidasRegistradas[instrumento.Name] = 1);
        observador.SetMeasurementEventCallback<long>((instrumento, _, _, _) => medidasRegistradas[instrumento.Name] = 1);
        observador.Start();

        var destino = new NotificadorEspiao();
        var lote = new OutboxAvisosService(banco.App, destino);

        // Drena quaisquer avisos anteriores de outros testes antes de medir o evento isolado.
        while (await lote.ProcessarAsync(default) > 0)
        {
        }

        destino.Recebidos.Clear();

        var pessoa = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var registrar = new RegistrarTransacaoHandler(
            new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App))),
            TimeProvider.System);

        await registrar.ExecutarAsync(
            pessoa,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoDespesa, "Teste", "Geral", 1, Lancamento.MeioPix),
            default);

        destino.Falhar = true;
        Assert.Equal(1, await lote.ProcessarAsync(default));
        var aviso = Assert.Single(destino.Recebidos);

        destino.Falhar = false;
        await using var contexto = banco.CriarContextoAdmin();
        await contexto.Database.ExecuteSqlAsync($"UPDATE financeiro.outbox SET proxima = now() WHERE id = {aviso.Id}");

        await using (var reservar = banco.App.CreateCommand("SELECT id FROM financeiro.reservar()"))
        {
            Assert.Equal(aviso.Id, await reservar.ExecuteScalarAsync());
        }

        // Enquanto reservado por outra instância, o lote não processa o evento em duplicidade.
        Assert.Equal(0, await lote.ProcessarAsync(default));

        await contexto.Database.ExecuteSqlAsync($"UPDATE financeiro.outbox SET proxima = now() WHERE id = {aviso.Id}");
        Assert.Equal(1, await new OutboxAvisosService(banco.App, destino).ProcessarAsync(default));
        Assert.Equal(aviso, destino.Recebidos.Last());
        Assert.Equal(0, await lote.ProcessarAsync(default));

        foreach (var metrica in new[] { "idade_pendente", "falhas", "retentativas", "atraso" })
        {
            Assert.True(medidasRegistradas.ContainsKey(metrica), metrica);
        }
    }

    [Fact]
    public async Task HubAvisos_DeveValidarOrigemDrenarPendenciasAposReinicioENotificarWebEMobileAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var cancellationToken = limite.Token;

        var sessaoWeb = new Identidade(contexto.Pessoa.Usuario, Guid.NewGuid());
        await PrepararSessoesWebEBearerAsync(contexto, sessaoWeb, cancellationToken);

        // Simula commit em uma instância cujo despachante está suspenso antes de iniciar a nova instância.
        var usuarioPendente = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await using (var hostSemDespacho = contexto.CriarHost(configurar: builder =>
            builder.ConfigureServices(servicos => servicos.AddSingleton(banco.App))))
        {
            await using var escopoParado = hostSemDespacho.Services.CreateAsyncScope();
            var incluir = escopoParado.ServiceProvider.GetRequiredService<RegistrarTransacaoHandler>();
            await incluir.ExecutarAsync(
                usuarioPendente,
                new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoDespesa, "Teste", "Geral", 1, Lancamento.MeioPix),
                cancellationToken);
        }

        await using var contextoDb = banco.CriarContextoAdmin();
        Assert.True(await ExisteOutboxPendenteAsync(contextoDb, usuarioPendente.Usuario, cancellationToken));

        await using var host = CriarHostComTempoReal(contexto, ativarOutbox: true);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            ConectarWebSocketAsync(host.Server, contexto, navegador: true, origem: "https://fora.invalid", cancellationToken: cancellationToken));

        while (await ExisteOutboxPendenteAsync(contextoDb, usuarioPendente.Usuario, cancellationToken))
        {
            await Task.Delay(10, cancellationToken);
        }

        using var socketWeb = await ConectarWebSocketAsync(host.Server, contexto, navegador: true, OrigemWebPermitida, cancellationToken: cancellationToken);
        using var socketMobile = await ConectarWebSocketAsync(host.Server, contexto, navegador: false, OrigemWebPermitida, cancellationToken: cancellationToken);
        await NegociarProtocoloJsonAsync(socketWeb, cancellationToken);
        await NegociarProtocoloJsonAsync(socketMobile, cancellationToken);

        var conexoes = host.Services.GetRequiredService<ConexoesAtivasRegistry>();
        await AguardarQuantidadeConexoesAsync(conexoes, esperado: 2, cancellationToken);

        await using var escopo = host.Services.CreateAsyncScope();
        var notificador = escopo.ServiceProvider.GetRequiredService<INotificacaoTempoRealService>();
        var aviso = new Aviso("ContaAlterada", 1, Guid.NewGuid(), Guid.NewGuid(), 1);

        // Aviso de outro usuário não deve alcançar as conexões desta conta.
        await notificador.EnviarAsync(Guid.NewGuid(), aviso with {
            Revisao = 99
        }, cancellationToken);
        await notificador.EnviarAsync(contexto.Pessoa.Usuario, aviso, cancellationToken);

        foreach (var socket in new[] { socketWeb, socketMobile })
        {
            var quadros = await LerQuadrosAsync(socket, cancellationToken);
            var mensagem = JsonNode.Parse(Assert.Single(quadros))!;
            Assert.Equal("ContaAlterada", mensagem["target"]!.GetValue<string>());

            var argumentos = mensagem["arguments"]![0]!.AsObject();
            Assert.Equal(5, argumentos.Count);
            Assert.Equal(1, argumentos["revisao"]!.GetValue<long>());
        }
    }

    [Fact]
    public async Task HubAvisos_DeveEncerrarSessaoRevogadaEReconciliarAposDesconexaoAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var cancellationToken = limite.Token;

        var sessaoWeb = new Identidade(contexto.Pessoa.Usuario, Guid.NewGuid());
        await PrepararSessoesWebEBearerAsync(contexto, sessaoWeb, cancellationToken);

        // Cria a revisão 1 inicial e aguarda a drenagem da outbox antes de conectar os sockets.
        var registrarInicial = new RegistrarTransacaoHandler(
            new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App))),
            TimeProvider.System);
        await registrarInicial.ExecutarAsync(
            contexto.Pessoa,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoDespesa, "Inicial", "Geral", 1, Lancamento.MeioPix),
            cancellationToken);

        await using var host = CriarHostComTempoReal(contexto, ativarOutbox: true);
        using var http = host.CreateClient();
        http.DefaultRequestHeaders.Authorization = new("Bearer", contexto.GerarTokenBearer());

        await using var contextoDb = banco.CriarContextoAdmin();
        while (await ExisteOutboxPendenteAsync(contextoDb, contexto.Pessoa.Usuario, cancellationToken))
        {
            await Task.Delay(10, cancellationToken);
        }

        using var socketWeb = await ConectarWebSocketAsync(host.Server, contexto, navegador: true, OrigemWebPermitida, cancellationToken: cancellationToken);
        using var socketMobile = await ConectarWebSocketAsync(host.Server, contexto, navegador: false, OrigemWebPermitida, cancellationToken: cancellationToken);
        await NegociarProtocoloJsonAsync(socketWeb, cancellationToken);
        await NegociarProtocoloJsonAsync(socketMobile, cancellationToken);

        var conexoes = host.Services.GetRequiredService<ConexoesAtivasRegistry>();
        await AguardarQuantidadeConexoesAsync(conexoes, esperado: 2, cancellationToken);

        const string rota = "/api/v1/transacoes";
        var inicial = await http.GetAsync(rota, cancellationToken);
        http.DefaultRequestHeaders.IfNoneMatch.Add(inicial.Headers.ETag!);

        var sessoes = new SessaoRepository(banco.App);
        await sessoes.RevogarAsync(sessaoWeb, todas: false, cancellationToken);

        var nova = new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoReceita, "Teste", "Geral", 50, Lancamento.MeioDinheiro);
        (await http.PostAsJsonAsync(rota, nova, cancellationToken)).EnsureSuccessStatusCode();

        await AguardarQuadroComTextoAsync(socketMobile, "\"revisao\":2", cancellationToken);
        await AguardarEncerramentoAsync(socketWeb, cancellationToken);

        socketMobile.Abort();
        await AguardarQuantidadeConexoesAsync(conexoes, esperado: 0, cancellationToken);

        (await http.PostAsJsonAsync(rota, nova with {
            Chave = Guid.NewGuid(),
            Id = Guid.NewGuid()
        }, cancellationToken))
            .EnsureSuccessStatusCode();

        while (await ExisteOutboxPendenteAsync(contextoDb, contexto.Pessoa.Usuario, cancellationToken))
        {
            await Task.Delay(10, cancellationToken);
        }

        using var retomada = await ConectarWebSocketAsync(host.Server, contexto, navegador: false, OrigemWebPermitida, cancellationToken: cancellationToken);
        await NegociarProtocoloJsonAsync(retomada, cancellationToken);
        await AguardarQuantidadeConexoesAsync(conexoes, esperado: 1, cancellationToken);

        var recuperado = await http.GetFromJsonAsync<Historico>(rota, cancellationToken);
        Assert.Equal(3, recuperado!.Revisao);
        Assert.Equal(3, recuperado.Quantidade);

        await using var escopo = host.Services.CreateAsyncScope();
        var notificador = escopo.ServiceProvider.GetRequiredService<INotificacaoTempoRealService>();
        var avisoBase = new Aviso("ContaAlterada", 1, Guid.NewGuid(), Guid.NewGuid(), 3);

        // Entregas duplicadas ou fora de ordem não corrompem o estado HTTP autoritativo.
        foreach (var revisao in new long[] { 3, 3, 2 })
        {
            await notificador.EnviarAsync(contexto.Pessoa.Usuario, avisoBase with {
                Revisao = revisao
            }, cancellationToken);
            await AguardarQuadroComTextoAsync(retomada, $"\"revisao\":{revisao}", cancellationToken);
        }

        Assert.Equal(3, (await http.GetFromJsonAsync<Historico>(rota, cancellationToken))!.Quantidade);
    }

    [Fact]
    public async Task HubAvisos_DeveEncerrarSessaoExcluidaNoAuthEPropagarRevogacaoGlobalEntreReplicasAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var cancellationToken = limite.Token;

        var outraSessao = new Identidade(contexto.Pessoa.Usuario, Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(contexto.Pessoa, cancellationToken);
        await banco.InserirSessaoAuthAsync(outraSessao, cancellationToken);

        await using var hostPrincipal = CriarHostComTempoReal(contexto, ativarOutbox: false);
        await using var hostReplica = CriarHostComTempoReal(contexto, ativarOutbox: false);

        using var socketOriginal = await ConectarWebSocketAsync(hostPrincipal.Server, contexto, navegador: false, OrigemWebPermitida, cancellationToken: cancellationToken);
        using var socketParalelo = await ConectarWebSocketAsync(
            hostPrincipal.Server,
            contexto,
            navegador: false,
            OrigemWebPermitida,
            token: contexto.GerarTokenBearer(identidade: outraSessao),
            cancellationToken: cancellationToken);

        await NegociarProtocoloJsonAsync(socketOriginal, cancellationToken);
        await NegociarProtocoloJsonAsync(socketParalelo, cancellationToken);

        var conexoesPrincipal = hostPrincipal.Services.GetRequiredService<ConexoesAtivasRegistry>();
        await AguardarQuantidadeConexoesAsync(conexoesPrincipal, esperado: 2, cancellationToken);

        await using var contextoDb = banco.CriarContextoAdmin();
        await contextoDb.Database.ExecuteSqlAsync($"DELETE FROM auth.sessions WHERE id = {contexto.Pessoa.Sessao}", cancellationToken);

        await using var escopoPrincipal = hostPrincipal.Services.CreateAsyncScope();
        var notificadorPrincipal = escopoPrincipal.ServiceProvider.GetRequiredService<INotificacaoTempoRealService>();
        var aviso = new Aviso("ContaAlterada", 1, Guid.NewGuid(), Guid.NewGuid(), 3);

        var cronometro = Stopwatch.StartNew();
        await notificadorPrincipal.EnviarAsync(contexto.Pessoa.Usuario, aviso, cancellationToken);
        await AguardarEncerramentoAsync(socketOriginal, cancellationToken);
        Assert.True(cronometro.Elapsed < TimeSpan.FromSeconds(2));
        await AguardarQuadroComTextoAsync(socketParalelo, "\"revisao\":3", cancellationToken);

        using var socketMigrado = await ConectarWebSocketAsync(
            hostReplica.Server,
            contexto,
            navegador: false,
            OrigemWebPermitida,
            token: contexto.GerarTokenBearer(identidade: outraSessao),
            cancellationToken: cancellationToken);
        await NegociarProtocoloJsonAsync(socketMigrado, cancellationToken);

        var conexoesReplica = hostReplica.Services.GetRequiredService<ConexoesAtivasRegistry>();
        await AguardarQuantidadeConexoesAsync(conexoesReplica, esperado: 1, cancellationToken);

        await using var escopoReplica = hostReplica.Services.CreateAsyncScope();
        var notificadorReplica = escopoReplica.ServiceProvider.GetRequiredService<INotificacaoTempoRealService>();
        await notificadorReplica.EnviarAsync(contexto.Pessoa.Usuario, aviso with {
            Revisao = 1
        }, cancellationToken);
        await AguardarQuadroComTextoAsync(socketMigrado, "\"revisao\":1", cancellationToken);

        var sessoes = new SessaoRepository(banco.App);
        await sessoes.RevogarAsync(outraSessao, todas: true, cancellationToken);

        cronometro.Restart();
        await Task.WhenAll(
            notificadorPrincipal.EnviarAsync(contexto.Pessoa.Usuario, aviso, cancellationToken),
            notificadorReplica.EnviarAsync(contexto.Pessoa.Usuario, aviso, cancellationToken));

        await AguardarEncerramentoAsync(socketParalelo, cancellationToken);
        await AguardarEncerramentoAsync(socketMigrado, cancellationToken);
        Assert.True(cronometro.Elapsed < TimeSpan.FromSeconds(2));
    }

    [Fact]
    public async Task HubAvisos_DeveEncerrarConexaoQuandoSessaoNoBancoOuJwtExpirarAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var cancellationToken = limite.Token;

        await using var host = CriarHostComTempoReal(contexto, ativarOutbox: false);
        var conexoes = host.Services.GetRequiredService<ConexoesAtivasRegistry>();
        await using var escopo = host.Services.CreateAsyncScope();
        var notificador = escopo.ServiceProvider.GetRequiredService<INotificacaoTempoRealService>();
        var aviso = new Aviso("ContaAlterada", 1, Guid.NewGuid(), Guid.NewGuid(), 1);

        // Cenário 1: sessão expira na tabela privado.sessoes.
        var sessaoTemporaria = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(sessaoTemporaria, cancellationToken);

        using var socketSessaoCurta = await ConectarWebSocketAsync(
            host.Server,
            contexto,
            navegador: false,
            OrigemWebPermitida,
            token: contexto.GerarTokenBearer(identidade: sessaoTemporaria),
            cancellationToken: cancellationToken);
        await NegociarProtocoloJsonAsync(socketSessaoCurta, cancellationToken);
        await AguardarQuantidadeConexoesAsync(conexoes, esperado: 1, cancellationToken);

        await using var contextoDb = banco.CriarContextoAdmin();
        await contextoDb.Database.ExecuteSqlAsync(
            $"UPDATE privado.sessoes SET expira = now() WHERE id = {sessaoTemporaria.Sessao}",
            cancellationToken);

        await notificador.EnviarAsync(sessaoTemporaria.Usuario, aviso, cancellationToken);
        await AguardarEncerramentoAsync(socketSessaoCurta, cancellationToken);
        await AguardarQuantidadeConexoesAsync(conexoes, esperado: 0, cancellationToken);

        // Cenário 2: claim exp do JWT vence durante a conexão aberta.
        var sessaoJwtCurto = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(sessaoJwtCurto, cancellationToken);

        using var socketJwtExpirado = await ConectarWebSocketAsync(
            host.Server,
            contexto,
            navegador: false,
            OrigemWebPermitida,
            token: contexto.GerarTokenBearer(identidade: sessaoJwtCurto, minutosValidade: 1, diferencaEmissaoSegundos: -57),
            cancellationToken: cancellationToken);
        await NegociarProtocoloJsonAsync(socketJwtExpirado, cancellationToken);
        await AguardarQuantidadeConexoesAsync(conexoes, esperado: 1, cancellationToken);

        await Task.Delay(TimeSpan.FromSeconds(3.1), cancellationToken);
        await notificador.EnviarAsync(sessaoJwtCurto.Usuario, aviso, cancellationToken);
        await AguardarEncerramentoAsync(socketJwtExpirado, cancellationToken);
    }

    private WebApplicationFactory<Program> CriarHostComTempoReal(ContextoHttpDeTeste contexto, bool ativarOutbox) =>
        contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", OrigemWebPermitida);
            if (ativarOutbox)
            {
                builder.UseSetting("Outbox:Ativa", "true");
            }

            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton(banco.App);
                servicos.AddScoped<ISessaoRepository, SessaoRepository>();
            });
        });

    private async Task PrepararSessoesWebEBearerAsync(
        ContextoHttpDeTeste contexto,
        Identidade sessaoWeb,
        CancellationToken cancellationToken)
    {
        await using var contextoDb = banco.CriarContextoAdmin();
        await contextoDb.Database.ExecuteSqlAsync($"""
            INSERT INTO auth.sessions (id, user_id)
            VALUES ({sessaoWeb.Sessao}, {sessaoWeb.Usuario}),
                   ({contexto.Pessoa.Sessao}, {contexto.Pessoa.Usuario});
            INSERT INTO privado.sessoes (id, usuario, referencia, credencial)
            VALUES ({sessaoWeb.Sessao}, {sessaoWeb.Usuario}, {contexto.HashCookieOpaco}, decode('01', 'hex'));
            """, cancellationToken);
    }

    private static Task<bool> ExisteOutboxPendenteAsync(
        Cash.Infrastructure.Banco contextoDb,
        Guid usuario,
        CancellationToken cancellationToken) =>
        contextoDb.Database.SqlQuery<bool>($"""
            SELECT EXISTS (
                SELECT
                FROM financeiro.outbox
                WHERE usuario = {usuario}
                  AND concluido IS NULL
            ) AS "Value"
            """).SingleAsync(cancellationToken);

    private static Task<WebSocket> ConectarWebSocketAsync(
        TestServer servidor,
        ContextoHttpDeTeste contexto,
        bool navegador,
        string origem,
        string? token = null,
        CancellationToken cancellationToken = default)
    {
        var cliente = servidor.CreateWebSocketClient();
        cliente.ConfigureRequest = requisicao =>
        {
            requisicao.Headers.Origin = origem;
            if (navegador)
            {
                requisicao.Headers.Cookie = $"{PoliticaDeEntrada.CookieSessao}={contexto.CookieOpaco}";
                requisicao.Headers[PoliticaDeEntrada.CabecalhoProxy] = contexto.ProvaProxy;
            }
            else
            {
                requisicao.Headers.Authorization = "Bearer " + (token ?? contexto.GerarTokenBearer());
            }
        };

        return cliente.ConnectAsync(new Uri("wss://localhost" + AvisosHub.Caminho), cancellationToken);
    }

    private static async Task NegociarProtocoloJsonAsync(WebSocket socket, CancellationToken cancellationToken)
    {
        await socket.SendAsync(
            "{\"protocol\":\"json\",\"version\":1}\u001e"u8.ToArray(),
            WebSocketMessageType.Text,
            endOfMessage: true,
            cancellationToken);
        var quadros = await LerQuadrosAsync(socket, cancellationToken);
        Assert.Equal("{}", Assert.Single(quadros));
    }

    private static async Task AguardarQuantidadeConexoesAsync(
        ConexoesAtivasRegistry conexoes,
        int esperado,
        CancellationToken cancellationToken)
    {
        while (conexoes.Quantidade != esperado)
        {
            await Task.Delay(10, cancellationToken);
        }
    }

    private static async Task<string[]> LerQuadrosAsync(WebSocket socket, CancellationToken cancellationToken)
    {
        var buffer = new byte[4096];
        var resultado = await socket.ReceiveAsync(buffer, cancellationToken);
        Assert.True(resultado.EndOfMessage);

        if (resultado.MessageType == WebSocketMessageType.Close || resultado.Count == 0)
        {
            return [];
        }

        var texto = Encoding.UTF8.GetString(buffer, 0, resultado.Count);
        return texto.Split(SeparadorQuadroSignalR, StringSplitOptions.RemoveEmptyEntries);
    }

    private static async Task AguardarQuadroComTextoAsync(
        WebSocket socket,
        string esperado,
        CancellationToken cancellationToken)
    {
        while (true)
        {
            var quadros = await LerQuadrosAsync(socket, cancellationToken);
            if (quadros.Any(quadro => quadro.Contains(esperado, StringComparison.Ordinal)))
            {
                return;
            }
        }
    }

    private static async Task AguardarEncerramentoAsync(WebSocket socket, CancellationToken cancellationToken)
    {
        try
        {
            while (true)
            {
                var quadros = await LerQuadrosAsync(socket, cancellationToken);
                if (quadros.Length == 0 || quadros.Any(quadro => JsonNode.Parse(quadro)!["type"]!.GetValue<int>() == 7))
                {
                    return;
                }
            }
        }
        catch (WebSocketException)
        {
            // Encerramento abrupto do servidor após revogação ou expiração também é esperado.
        }
    }
}
