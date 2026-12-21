using System.Diagnostics;
using Cash.Application.Contratos.Autenticacao;
using Cash.Infrastructure.Repositories;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Xunit.Abstractions;

namespace Cash.IntegrationTests.Autenticacao;

/// <summary>
/// Verifica vínculo entre usuário e sessão, revogação individual e global, exclusão no provedor,
/// expiração por inatividade (30 min), validade absoluta (12 h) e latência de consulta.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class SessoesEValidadeTests(BancoDeTestesFixture banco, ITestOutputHelper saida)
{
    [Fact]
    public async Task Sessoes_DeveValidarTitularidadeRevogarIndividualmenteERespeitarExclusaoNoAuthAsync()
    {
        var usuarioA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var usuarioB = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await banco.InserirSessaoCompletaAsync(usuarioA);
        await banco.InserirSessaoCompletaAsync(usuarioB);

        var sessoes = new SessaoRepository(banco.App);

        Assert.Equal(usuarioA, await sessoes.ConsultarPorBearerAsync(usuarioA, default));
        Assert.Null(await sessoes.ConsultarPorBearerAsync(new Identidade(usuarioB.Usuario, usuarioA.Sessao), default));

        await sessoes.RevogarAsync(usuarioA, todas: false, default);
        Assert.Null(await sessoes.ConsultarPorBearerAsync(usuarioA, default));
        Assert.Equal(usuarioB, await sessoes.ConsultarPorBearerAsync(usuarioB, default));

        await using var contexto = banco.CriarContextoAdmin();
        await contexto.Database.ExecuteSqlAsync($"DELETE FROM auth.sessions WHERE id = {usuarioB.Sessao}");

        Assert.Null(await sessoes.ConsultarPorBearerAsync(usuarioB, default));
    }

    [Fact]
    public async Task Revogacao_IndividualPreservaOutrasSessoesEGlobalBloqueiaTodasDaContaAsync()
    {
        var usuario = Guid.NewGuid();
        var sessaoA = await CriarSessaoNoAuthAsync(usuario);
        var sessaoB = await CriarSessaoNoAuthAsync(usuario);
        var sessaoC = await CriarSessaoNoAuthAsync(usuario);
        var sessoes = new SessaoRepository(banco.App);

        Assert.Equal(sessaoA, await sessoes.ConsultarPorBearerAsync(sessaoA, default));
        Assert.Equal(sessaoB, await sessoes.ConsultarPorBearerAsync(sessaoB, default));

        await sessoes.RevogarAsync(sessaoA, todas: false, default);
        Assert.Null(await sessoes.ConsultarPorBearerAsync(sessaoA, default));
        Assert.Equal(sessaoB, await sessoes.ConsultarPorBearerAsync(sessaoB, default));

        await sessoes.RevogarAsync(sessaoB, todas: true, default);
        Assert.Null(await sessoes.ConsultarPorBearerAsync(sessaoB, default));
        Assert.Null(await sessoes.ConsultarPorBearerAsync(sessaoC, default));
    }

    [Fact]
    public async Task Validade_DeveBloquearAposInatividadeDe30MinutosEValidadeAbsolutaDe12HorasAsync()
    {
        var usuario = Guid.NewGuid();
        var sessaoInativa = await CriarSessaoNoAuthAsync(usuario);
        var sessoes = new SessaoRepository(banco.App);

        var latenciasMs = new List<double>(100);
        for (var indice = 0; indice < 100; indice++)
        {
            var inicio = Stopwatch.GetTimestamp();
            Assert.Equal(sessaoInativa, await sessoes.ConsultarPorBearerAsync(sessaoInativa, default));
            latenciasMs.Add(Stopwatch.GetElapsedTime(inicio).TotalMilliseconds);
        }

        latenciasMs.Sort();
        saida.WriteLine($"100 consultas, pool 1, p50={latenciasMs[49]:F2} ms, p95={latenciasMs[94]:F2} ms");

        await using var contexto = banco.CriarContextoAdmin();
        await contexto.Database.ExecuteSqlAsync(
            $"UPDATE privado.sessoes SET atividade = now() - interval '31 minutes' WHERE id = {sessaoInativa.Sessao}");
        Assert.Null(await sessoes.ConsultarPorBearerAsync(sessaoInativa, default));

        var sessaoExpirada = await CriarSessaoNoAuthAsync(usuario);
        await contexto.Database.ExecuteSqlAsync(
            $"UPDATE auth.sessions SET created_at = now() - interval '13 hours' WHERE id = {sessaoExpirada.Sessao}");
        Assert.Null(await sessoes.ConsultarPorBearerAsync(sessaoExpirada, default));
    }

    private async Task<Identidade> CriarSessaoNoAuthAsync(Guid usuario)
    {
        var identidade = new Identidade(usuario, Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(identidade);
        return identidade;
    }
}
