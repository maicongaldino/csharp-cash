using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Cash.Api.Authentication;
using Cash.Application.Cartoes.UseCases.Salvar;
using Cash.Application.Consultas;
using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;
using Cash.Application.Contracts.TempoReal;
using Cash.Application.GastosFixos.UseCases.Pagar;
using Cash.Application.GastosFixos.UseCases.Salvar;
using Cash.Application.Planejamento.UseCases.Salvar;
using Cash.Application.Transacoes.UseCases.Registrar;
using Cash.Domain.Entities;
using Cash.Infrastructure.Data;
using Cash.Infrastructure.Recovery;
using Cash.Infrastructure.Repositories;
using Cash.Infrastructure.Services;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;
using Xunit.Abstractions;

namespace Cash.IntegrationTests.Recuperacao;

/// <summary>
/// Ensaia os cenários de proteção e recuperação da CASH-0102, ADR-0009 e ADR-0010 em PostgreSQL 18 descartável:
/// cópia externa cifrada sem segredos, falha de chave/adulteração, restauração total em alvo isolado,
/// restauração individual da conta A sem afetar B, troca de geração, não-ressurreição de sessões e outbox neutralizada.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class EnsaioRecuperacaoTests(BancoDeTestesFixture banco, ITestOutputHelper saida)
{
    private sealed class ProvedorRenovacaoProibida : IIdentidadeProvider
    {
        public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<Credencial?> EntrarComCodigoPkceAsync(string codigoAutorizacao, string verificadorPkce, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<Credencial?> EntrarComIdTokenGoogleAsync(string idToken, string nonce, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<Credencial?> RenovarAsync(string tokenRenovacao, CancellationToken cancellationToken) =>
            throw new InvalidOperationException("Sessão restaurada não pode chegar ao provedor de renovação.");
    }

    private sealed class NotificadorEspiao : INotificacaoTempoRealService
    {
        public List<Aviso> Recebidos { get; } = [];

        public Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken cancellationToken)
        {
            Recebidos.Add(aviso);
            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task BackupExternoCifrado_DeveOmitirSegredosERejeitarChaveIndisponivelOuAdulteracaoAsync()
    {
        var conta = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(conta);

        var segredoRefresh = "refresh-token-ultrassecreto-" + Guid.NewGuid().ToString("N");
        var descricaoSensivel = "DescricaoConfidencial-" + Guid.NewGuid().ToString("N");

        var sessaoWebService = new SessaoWebService(
            banco.App,
            new DataProtectionCredencialProtector(new EphemeralDataProtectionProvider()),
            new ProvedorRenovacaoProibida());
        var cookie = await sessaoWebService.AbrirAsync(new Credencial(conta, segredoRefresh), default);
        Assert.NotNull(cookie);

        var registrar = new RegistrarTransacaoHandler(
            new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App))),
            TimeProvider.System);
        await registrar.ExecutarAsync(
            conta,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoDespesa, descricaoSensivel, "Casa", 9876, Lancamento.MeioPix),
            default);

        var chaveCifragem = RandomNumberGenerator.GetBytes(32);
        var chaveAutenticacao = RandomNumberGenerator.GetBytes(32);

        var pacote = await CopiaDeSegurancaService.ExportarAsync(
            banco.Admin,
            chaveId: "chave-ensaio-v1",
            chaveCifragem,
            chaveAutenticacao,
            TimeProvider.System,
            default);

        var pacoteJson = JsonSerializer.Serialize(pacote);
        Assert.DoesNotContain(segredoRefresh, pacoteJson);
        Assert.DoesNotContain(descricaoSensivel, pacoteJson);
        Assert.Equal("chave-ensaio-v1", pacote.Manifesto.ChaveId);
        Assert.Equal("20261228000100_FotoPerfilUsuario", pacote.Manifesto.UltimaMigration);
        Assert.True(pacote.Manifesto.ContagensPorTabela["financeiro.transacoes"] >= 1);

        // Chave indisponível ou incorreta impede a abertura do pacote.
        Assert.ThrowsAny<CryptographicException>(() => pacote.Abrir(chaveCifragem: null, chaveAutenticacao));
        Assert.ThrowsAny<CryptographicException>(() => pacote.Abrir(RandomNumberGenerator.GetBytes(32), chaveAutenticacao));
        Assert.ThrowsAny<CryptographicException>(() => pacote.Abrir(chaveCifragem, RandomNumberGenerator.GetBytes(32)));

        // Adulteração no texto cifrado ou no manifesto falha na verificação autenticada.
        var bytesCifrados = Convert.FromBase64String(pacote.DadosCifradosBase64);
        bytesCifrados[0] ^= 0xFF;
        var pacoteAdulterado = pacote with {
            DadosCifradosBase64 = Convert.ToBase64String(bytesCifrados)
        };
        Assert.ThrowsAny<CryptographicException>(() => pacoteAdulterado.Abrir(chaveCifragem, chaveAutenticacao));

        var manifestoAdulterado = pacote with {
            Manifesto = pacote.Manifesto with {
                ChaveId = "outra-chave"
            }
        };
        Assert.ThrowsAny<CryptographicException>(() => manifestoAdulterado.Abrir(chaveCifragem, chaveAutenticacao));
    }

    [Fact]
    public async Task RestauracaoCompletaEmAlvoIsolado_DeveRecuperarContasTrocarGeracaoENaoRessuscitarSessoesAsync()
    {
        var contaA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var contaB = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var sessaoWebA = new Identidade(contaA.Usuario, Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(contaA);
        await banco.InserirSessaoAuthAsync(contaB);
        await banco.InserirSessaoAuthAsync(sessaoWebA);

        var sessaoRepositoryOrigem = new SessaoRepository(banco.App);
        Assert.Equal(contaA, await sessaoRepositoryOrigem.ConsultarPorBearerAsync(contaA, default));

        var protetorInicial = new DataProtectionCredencialProtector(new EphemeralDataProtectionProvider());
        var sessaoWebOrigem = new SessaoWebService(banco.App, protetorInicial, new ProvedorRenovacaoProibida());
        var cookieWebA = await sessaoWebOrigem.AbrirAsync(new Credencial(sessaoWebA, "refresh-antigo-a"), default);
        Assert.NotNull(cookieWebA);
        var hashCookieWebA = SHA256.HashData(Encoding.UTF8.GetBytes(cookieWebA));

        var confirmacaoOrigem = new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App));
        var cartoesOrigem = new SalvarCartaoHandler(new CartaoRepository(confirmacaoOrigem));
        var fixosOrigem = new SalvarFixoHandler(new GastoFixoRepository(confirmacaoOrigem));
        var planosOrigem = new SalvarPlanoHandler(new PlanejamentoRepository(confirmacaoOrigem));
        var transacoesOrigem = new RegistrarTransacaoHandler(new LancamentoRepository(confirmacaoOrigem), TimeProvider.System);
        var pagamentosOrigem = new RegistrarPagamentoHandler(new LancamentoRepository(confirmacaoOrigem), TimeProvider.System);

        var cartaoA = new DadosCartao(Guid.NewGuid(), Guid.NewGuid(), 0, "Cartao A", false, 500_00);
        await cartoesOrigem.ExecutarAsync(contaA, cartaoA, default);
        await planosOrigem.ExecutarAsync(contaA, new Plano(Guid.NewGuid(), Guid.NewGuid(), 0, 800_000, 100_000, 2_000_000, 20m, "Reserva"), default);

        var fixoA = new DadosFixo(Guid.NewGuid(), Guid.NewGuid(), 0, "Aluguel", "Casa", 10, 150_000, new DateOnly(2026, 1, 1));
        await fixosOrigem.ExecutarAsync(contaA, fixoA, default);

        var pagamentoA = new Pagamento(Guid.NewGuid(), Guid.NewGuid(), fixoA.Id, 1, new DateOnly(2026, 1, 1), Lancamento.MeioCartao, new DateOnly(2026, 1, 10), cartaoA.Id);
        var reciboPagamentoA = await pagamentosOrigem.ExecutarAsync(contaA, pagamentoA, default);

        var lancamentoB = new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoReceita, "Salario B", "Geral", 420_000, Lancamento.MeioPix);
        await transacoesOrigem.ExecutarAsync(contaB, lancamentoB, default);

        // Captura ETag da conta A antes do ponto de backup (cliente que já descartou a fila confirmada).
        var leituraOrigem = new ConsultaFinanceiraRepository(new TransacaoDoUsuario(banco.App));
        var historicoAntes = await leituraOrigem.HistoricoAsync(contaA, 1, 50, (_, _) => false, default);
        Assert.NotNull(historicoAntes);
        var geracaoAnteriorA = historicoAntes.Geracao;
        var etagAnteriorA = $"\"v1-{geracaoAnteriorA:N}-{historicoAntes.Revisao}-1-50\"";

        // T1: captura cópia externa cifrada consistente.
        var chaveCifragem = RandomNumberGenerator.GetBytes(32);
        var chaveAutenticacao = RandomNumberGenerator.GetBytes(32);

        var cronometroExportacao = Stopwatch.StartNew();
        var pacote = await CopiaDeSegurancaService.ExportarAsync(
            banco.Admin,
            "chave-rto-v1",
            chaveCifragem,
            chaveAutenticacao,
            TimeProvider.System,
            default);
        cronometroExportacao.Stop();

        // T2 (após backup): operação adicional em A (janela RPO) + revogação da sessão Web A.
        await transacoesOrigem.ExecutarAsync(
            contaA,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoDespesa, "Pos-backup RPO", "Lazer", 5_000, Lancamento.MeioDinheiro),
            default);
        await sessaoRepositoryOrigem.RevogarAsync(sessaoWebA, todas: false, default);

        // Desastre simulado: cria um banco alvo totalmente isolado, aplica migrations via script idempotente e restaura T1.
        var nomeBancoAlvo = "cash_restore_" + Guid.NewGuid().ToString("N")[..12];
        var nomeRoleAppAlvo = "cash_restore_app_" + Guid.NewGuid().ToString("N")[..8];
        var senhaRoleAppAlvo = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));

        await using (var criarDb = banco.Admin.CreateCommand($"CREATE DATABASE {nomeBancoAlvo}"))
        {
            await criarDb.ExecuteNonQueryAsync();
        }

        await using (var criarRole = banco.Admin.CreateCommand(
            $"CREATE ROLE {nomeRoleAppAlvo} LOGIN PASSWORD '{senhaRoleAppAlvo}' IN ROLE cash_app"))
        {
            await criarRole.ExecuteNonQueryAsync();
        }

        try
        {
            var construtorAdminAlvo = new NpgsqlConnectionStringBuilder(banco.ConexaoAdmin) { Database = nomeBancoAlvo };
            await using var adminAlvo = NpgsqlDataSource.Create(construtorAdminAlvo.ConnectionString);

            var cronometroRto = Stopwatch.StartNew();

            await PrepararAuthBasicoAsync(adminAlvo);
            await ExecutarScriptIdempotenteAsync(adminAlvo);
            await InserirSessoesAuthAsync(adminAlvo, contaA, contaB, sessaoWebA);

            var resultado = await CopiaDeSegurancaService.RestaurarCompletoAsync(
                adminAlvo,
                pacote,
                chaveCifragem,
                chaveAutenticacao,
                default);

            cronometroRto.Stop();

            Assert.True(resultado.ContasRestauradas >= 2);
            Assert.True(resultado.SessoesInvalidas >= 2);

            var construtorAppAlvo = new NpgsqlConnectionStringBuilder(banco.ConexaoAdmin) {
                Database = nomeBancoAlvo,
                Username = nomeRoleAppAlvo,
                Password = senhaRoleAppAlvo,
                MaxPoolSize = 1
            };
            await using var appAlvo = NpgsqlDataSource.Create(construtorAppAlvo.ConnectionString);

            // 1. Nenhuma sessão revogada ou anterior ressuscita (nem Web, nem Bearer, nem renovação com chave rotacionada).
            var sessoesAlvo = new SessaoRepository(appAlvo);
            Assert.Null(await sessoesAlvo.ConsultarPorHashCookieAsync(hashCookieWebA, default));
            Assert.Null(await sessoesAlvo.ConsultarPorBearerAsync(contaA, default));
            Assert.Null(await sessoesAlvo.ConsultarPorBearerAsync(contaB, default));

            var protetorRotacionado = new DataProtectionCredencialProtector(new EphemeralDataProtectionProvider());
            var sessaoWebAlvo = new SessaoWebService(appAlvo, protetorRotacionado, new ProvedorRenovacaoProibida());
            Assert.False(await sessaoWebAlvo.RenovarAsync(sessaoWebA, default));

            // 2. Outbox pré-incidente neutralizada: nenhum aviso antigo é republicado ao reabrir.
            var espiao = new NotificadorEspiao();
            var outboxAlvo = new OutboxAvisosService(appAlvo, espiao);
            Assert.Equal(0, await outboxAlvo.ProcessarAsync(default));
            Assert.Empty(espiao.Recebidos);

            // 3. Integridade financeira, RLS entre contas A e B, recibos e nova geração invalidando ETag antigo.
            var novaSessaoA = new Identidade(contaA.Usuario, Guid.NewGuid());
            var novaSessaoB = new Identidade(contaB.Usuario, Guid.NewGuid());
            await InserirSessoesAuthAsync(adminAlvo, novaSessaoA, novaSessaoB);

            var leituraAlvo = new ConsultaFinanceiraRepository(new TransacaoDoUsuario(appAlvo));
            var historicoRestauradoA = await leituraAlvo.HistoricoAsync(novaSessaoA, 1, 50, (_, _) => false, default);
            var cadastrosRestauradosA = await leituraAlvo.CadastrosAsync(novaSessaoA, (_, _) => false, default);
            var historicoRestauradoB = await leituraAlvo.HistoricoAsync(novaSessaoB, 1, 50, (_, _) => false, default);

            Assert.NotNull(historicoRestauradoA);
            Assert.NotNull(cadastrosRestauradosA);
            Assert.NotNull(historicoRestauradoB);

            Assert.NotEqual(geracaoAnteriorA, historicoRestauradoA.Geracao);
            Assert.Equal(1, historicoRestauradoA.Quantidade);
            Assert.Equal(150_000, historicoRestauradoA.DespesasCentavos);
            Assert.Equal(new DateOnly(2026, 1, 1), Assert.Single(historicoRestauradoA.Itens).Competencia);
            Assert.Single(cadastrosRestauradosA.Cartoes);
            Assert.Equal("Reserva", cadastrosRestauradosA.Planejamento!.NomeObjetivo);

            // Isolamento RLS preservado: conta B vê apenas seu próprio lançamento.
            Assert.Equal(1, historicoRestauradoB.Quantidade);
            Assert.Equal(420_000, historicoRestauradoB.ReceitasCentavos);

            // Reenvio idempotente de pagamento confirmado até T1 devolve o mesmo recibo sem duplicar.
            var pagamentosAlvo = new RegistrarPagamentoHandler(
                new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(appAlvo))),
                TimeProvider.System);
            Assert.Equal(reciboPagamentoA, await pagamentosAlvo.ExecutarAsync(novaSessaoA, pagamentoA, default));

            // Cliente com ETag da geração anterior recebe 200 OK (não 304) via HTTP após reautenticação.
            using var contextoHttp = new ContextoHttpDeTeste(novaSessaoA);
            await using var hostAlvo = contextoHttp.CriarHost(configurar: builder =>
                builder.ConfigureServices(servicos =>
                {
                    servicos.AddSingleton(appAlvo);
                    servicos.AddScoped<ISessaoRepository, SessaoRepository>();
                }));
            using var http = hostAlvo.CreateClient();
            http.DefaultRequestHeaders.Authorization = new("Bearer", contextoHttp.GerarTokenBearer());
            http.DefaultRequestHeaders.TryAddWithoutValidation("If-None-Match", etagAnteriorA);

            var respostaReconciliacao = await http.GetAsync("/api/v1/transacoes");
            Assert.Equal(HttpStatusCode.OK, respostaReconciliacao.StatusCode);
            var reconciliado = await respostaReconciliacao.Content.ReadFromJsonAsync<Historico>();
            Assert.Equal(historicoRestauradoA.Geracao, reconciliado!.Geracao);

            var tamanhoBytes = JsonSerializer.SerializeToUtf8Bytes(pacote).Length;
            saida.WriteLine(
                $"Ensaio completo CASH-0102: export={cronometroExportacao.ElapsedMilliseconds} ms, " +
                $"rto_local={cronometroRto.ElapsedMilliseconds} ms, pacote={tamanhoBytes} bytes, " +
                $"perda_rpo_simulada=1 operacao pos-T1");
        }
        finally
        {
            await EncerrarBancoERoleAsync(nomeBancoAlvo, nomeRoleAppAlvo);
        }
    }

    [Fact]
    public async Task RestauracaoContaIndividual_DeveRecuperarContaASemAlterarDadosGeracaoOuSessaoDaContaBAsync()
    {
        var contaA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var contaB = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(contaA);
        await banco.InserirSessaoAuthAsync(contaB);

        var sessoes = new SessaoRepository(banco.App);
        Assert.Equal(contaA, await sessoes.ConsultarPorBearerAsync(contaA, default));
        Assert.Equal(contaB, await sessoes.ConsultarPorBearerAsync(contaB, default));

        var registrar = new RegistrarTransacaoHandler(
            new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App))),
            TimeProvider.System);

        await registrar.ExecutarAsync(
            contaA,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoReceita, "Receita Valida A", "Geral", 100_00, Lancamento.MeioPix),
            default);
        await registrar.ExecutarAsync(
            contaB,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoReceita, "Receita Inicial B", "Geral", 200_00, Lancamento.MeioPix),
            default);

        var leitura = new ConsultaFinanceiraRepository(new TransacaoDoUsuario(banco.App));
        var estadoAEmT1 = await leitura.HistoricoAsync(contaA, 1, 50, (_, _) => false, default);
        var estadoBEmT1 = await leitura.HistoricoAsync(contaB, 1, 50, (_, _) => false, default);

        var chaveCifragem = RandomNumberGenerator.GetBytes(32);
        var chaveAutenticacao = RandomNumberGenerator.GetBytes(32);

        // T1: backup consistente contendo A e B.
        var pacote = await CopiaDeSegurancaService.ExportarAsync(
            banco.Admin,
            "chave-individual-v1",
            chaveCifragem,
            chaveAutenticacao,
            TimeProvider.System,
            default);

        // Após T1: corrupção lógica em A e operação legítima posterior em B.
        await registrar.ExecutarAsync(
            contaA,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoDespesa, "Corrupcao Indevida A", "Outros", 999_99, Lancamento.MeioDinheiro),
            default);
        await registrar.ExecutarAsync(
            contaB,
            new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, Lancamento.TipoReceita, "Bonus Posterior B", "Geral", 300_00, Lancamento.MeioPix),
            default);

        var resultado = await CopiaDeSegurancaService.RestaurarContaIndividualAsync(
            banco.Admin,
            pacote,
            chaveCifragem,
            chaveAutenticacao,
            contaA.Usuario,
            default);

        Assert.Equal(1, resultado.ContasRestauradas);

        // Conta A volta ao estado de T1, troca de geração e invalida sessão anterior.
        Assert.Null(await sessoes.ConsultarPorBearerAsync(contaA, default));

        var novaSessaoA = new Identidade(contaA.Usuario, Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(novaSessaoA);

        var estadoARestaurado = await leitura.HistoricoAsync(novaSessaoA, 1, 50, (_, _) => false, default);
        Assert.NotNull(estadoARestaurado);
        Assert.NotEqual(estadoAEmT1!.Geracao, estadoARestaurado.Geracao);
        Assert.Equal(1, estadoARestaurado.Quantidade);
        Assert.Equal(100_00, estadoARestaurado.ReceitasCentavos);
        Assert.Equal(0, estadoARestaurado.DespesasCentavos);

        // Conta B permanece 100% intacta: mesma sessão ativa, mesma geração e novo lançamento preservado.
        Assert.Equal(contaB, await sessoes.ConsultarPorBearerAsync(contaB, default));
        var estadoBDepois = await leitura.HistoricoAsync(contaB, 1, 50, (_, _) => false, default);
        Assert.NotNull(estadoBDepois);
        Assert.Equal(estadoBEmT1!.Geracao, estadoBDepois.Geracao);
        Assert.Equal(2, estadoBDepois.Revisao);
        Assert.Equal(2, estadoBDepois.Quantidade);
        Assert.Equal(500_00, estadoBDepois.ReceitasCentavos);
    }

    private static async Task PrepararAuthBasicoAsync(NpgsqlDataSource adminAlvo)
    {
        await using var comando = adminAlvo.CreateCommand("""
            CREATE SCHEMA IF NOT EXISTS auth;
            CREATE TABLE IF NOT EXISTS auth.sessions (
                id uuid PRIMARY KEY,
                user_id uuid,
                not_after timestamptz,
                created_at timestamptz NOT NULL DEFAULT now()
            );
            """);
        await comando.ExecuteNonQueryAsync();
    }

    private static async Task ExecutarScriptIdempotenteAsync(NpgsqlDataSource adminAlvo)
    {
        var caminhoScript = Path.GetFullPath("../../../../../migrations/cash-idempotente.sql", AppContext.BaseDirectory);
        var sql = await File.ReadAllTextAsync(caminhoScript);

        await using var comando = adminAlvo.CreateCommand(sql);
        await comando.ExecuteNonQueryAsync();
    }

    private static async Task InserirSessoesAuthAsync(NpgsqlDataSource adminAlvo, params Identidade[] identidades)
    {
        foreach (var identidade in identidades)
        {
            await using var comando = adminAlvo.CreateCommand(
                "INSERT INTO auth.sessions (id, user_id) VALUES ($1, $2)");
            comando.Parameters.AddWithValue(identidade.Sessao);
            comando.Parameters.AddWithValue(identidade.Usuario);
            await comando.ExecuteNonQueryAsync();
        }
    }

    private async Task EncerrarBancoERoleAsync(string nomeBanco, string nomeRole)
    {
        await using (var terminarConexoes = banco.Admin.CreateCommand(
            $"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '{nomeBanco}' AND pid <> pg_backend_pid()"))
        {
            await terminarConexoes.ExecuteNonQueryAsync();
        }

        await using (var removerBanco = banco.Admin.CreateCommand($"DROP DATABASE IF EXISTS {nomeBanco}"))
        {
            await removerBanco.ExecuteNonQueryAsync();
        }

        await using (var removerRole = banco.Admin.CreateCommand($"DROP ROLE IF EXISTS {nomeRole}"))
        {
            await removerRole.ExecuteNonQueryAsync();
        }
    }
}
