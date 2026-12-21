using System.Data;
using System.Diagnostics.CodeAnalysis;
using System.Text.Json;
using Npgsql;

namespace Cash.Infrastructure.Recovery;

/// <summary>
/// Serviço operacional de exportação consistente cifrada e restauração segura (total ou individual por conta)
/// conforme ADR-0009 e ADR-0010. Deve ser executado exclusivamente por credencial administrativa de recuperação.
/// </summary>
public static class CopiaDeSegurancaService
{
    /// <summary>
    /// Captura uma fotografia transacional consistente (<c>REPEATABLE READ READ ONLY</c>) das tabelas financeiras
    /// e metadados de sessão, cifrando o resultado sem incluir chaves de Data Protection ou credenciais de refresh.
    /// </summary>
    public static async Task<PacoteDeBackupCifrado> ExportarAsync(
        NpgsqlDataSource fonteAdministrativa,
        string chaveId,
        byte[] chaveCifragem,
        byte[] chaveAutenticacao,
        TimeProvider relogio,
        CancellationToken cancellationToken)
    {
        await using var conexao = await fonteAdministrativa.OpenConnectionAsync(cancellationToken);
        await using var transacao = await conexao.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);

        await using (var somenteLeitura = new NpgsqlCommand("SET TRANSACTION READ ONLY", conexao))
        {
            await somenteLeitura.ExecuteNonQueryAsync(cancellationToken);
        }

        var ultimaMigration = await ConsultarUltimaMigrationAsync(conexao, cancellationToken);
        var snapshot = await CapturarSnapshotAsync(conexao, cancellationToken);

        await transacao.CommitAsync(cancellationToken);

        var cargaUtf8 = JsonSerializer.SerializeToUtf8Bytes(snapshot);
        return PacoteDeBackupCifrado.Criar(
            cargaUtf8,
            chaveId,
            chaveCifragem,
            chaveAutenticacao,
            ultimaMigration,
            snapshot.Contagens(),
            relogio.GetUtcNow());
    }

    /// <summary>
    /// Restaura um pacote cifrado completo em um banco alvo isolado já migrado, aplicando sanitização obrigatória
    /// antes da reabertura: nova geração por conta, revogação global de sessões restauradas e neutralização da outbox.
    /// </summary>
    public static async Task<ResultadoDeRestauracao> RestaurarCompletoAsync(
        NpgsqlDataSource destinoAdministrativo,
        PacoteDeBackupCifrado pacote,
        byte[]? chaveCifragem,
        byte[]? chaveAutenticacao,
        CancellationToken cancellationToken)
    {
        var snapshot = AbrirSnapshot(pacote, chaveCifragem, chaveAutenticacao);

        await using var conexao = await destinoAdministrativo.OpenConnectionAsync(cancellationToken);
        await using var transacao = await conexao.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        await LimparTabelasCompletasAsync(conexao, cancellationToken);
        await InserirDadosFinanceirosAsync(conexao, snapshot, filtroUsuario: null, cancellationToken);
        await InserirMetadadosDeSessaoAsync(conexao, snapshot, filtroUsuario: null, cancellationToken);

        var resultado = await SanitizarPosRestauracaoAsync(conexao, filtroUsuario: null, cancellationToken);
        await transacao.CommitAsync(cancellationToken);

        return resultado;
    }

    /// <summary>
    /// Restaura seletivamente uma única conta a partir do pacote cifrado sem alterar revisões, dados ou sessões de outras contas.
    /// </summary>
    public static async Task<ResultadoDeRestauracao> RestaurarContaIndividualAsync(
        NpgsqlDataSource destinoAdministrativo,
        PacoteDeBackupCifrado pacote,
        byte[]? chaveCifragem,
        byte[]? chaveAutenticacao,
        Guid usuarioAlvo,
        CancellationToken cancellationToken)
    {
        if (usuarioAlvo == Guid.Empty)
        {
            throw new ArgumentException("Usuário alvo inválido para restauração individual.", nameof(usuarioAlvo));
        }

        var snapshot = AbrirSnapshot(pacote, chaveCifragem, chaveAutenticacao);

        await using var conexao = await destinoAdministrativo.OpenConnectionAsync(cancellationToken);
        await using var transacao = await conexao.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        await LimparTabelasDaContaAsync(conexao, usuarioAlvo, cancellationToken);
        await InserirDadosFinanceirosAsync(conexao, snapshot, usuarioAlvo, cancellationToken);
        await InserirMetadadosDeSessaoAsync(conexao, snapshot, usuarioAlvo, cancellationToken);

        var resultado = await SanitizarPosRestauracaoAsync(conexao, usuarioAlvo, cancellationToken);
        await transacao.CommitAsync(cancellationToken);

        return resultado;
    }

    private static SnapshotDeRecuperacao AbrirSnapshot(
        PacoteDeBackupCifrado pacote,
        byte[]? chaveCifragem,
        byte[]? chaveAutenticacao)
    {
        var bytesClaros = pacote.Abrir(chaveCifragem, chaveAutenticacao);
        return JsonSerializer.Deserialize<SnapshotDeRecuperacao>(bytesClaros)
            ?? throw new InvalidOperationException("Conteúdo de snapshot inválido ou vazio.");
    }

    private static async Task<string> ConsultarUltimaMigrationAsync(
        NpgsqlConnection conexao,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(
            """SELECT "MigrationId" FROM "__EFMigrationsHistory" ORDER BY "MigrationId" DESC LIMIT 1""",
            conexao);
        return (string?)await comando.ExecuteScalarAsync(cancellationToken) ?? "nenhuma";
    }

    private static async Task<SnapshotDeRecuperacao> CapturarSnapshotAsync(
        NpgsqlConnection conexao,
        CancellationToken cancellationToken) =>
        new(
            await LerListaAsync(conexao, "SELECT usuario, revisao, geracao FROM financeiro.revisoes ORDER BY usuario",
                leitor => new RevisaoRegistro(leitor.GetGuid(0), leitor.GetInt64(1), leitor.GetGuid(2)), cancellationToken),
            await LerListaAsync(conexao, "SELECT usuario, id, versao, nome, limite_centavos, arquivado FROM financeiro.cartoes ORDER BY usuario, id",
                leitor => new CartaoRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.GetInt64(2),
                    leitor.GetString(3),
                    leitor.IsDBNull(4) ? null : leitor.GetInt64(4),
                    leitor.GetBoolean(5)), cancellationToken),
            await LerListaAsync(conexao, "SELECT usuario, id, versao, renda, guardado, objetivo, percentual, nome FROM financeiro.planos ORDER BY usuario",
                leitor => new PlanoRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.GetInt64(2),
                    leitor.GetInt64(3),
                    leitor.GetInt64(4),
                    leitor.GetInt64(5),
                    leitor.GetDecimal(6),
                    leitor.GetString(7)), cancellationToken),
            await LerListaAsync(conexao, "SELECT usuario, id, versao, dia, fim FROM financeiro.fixos ORDER BY usuario, id",
                leitor => new FixoRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.GetInt64(2),
                    leitor.GetInt16(3),
                    leitor.IsDBNull(4) ? null : leitor.GetFieldValue<DateOnly>(4)), cancellationToken),
            await LerListaAsync(conexao, "SELECT usuario, fixo, inicio, descricao, categoria, centavos FROM financeiro.condicoes ORDER BY usuario, fixo, inicio",
                leitor => new CondicaoRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.GetFieldValue<DateOnly>(2),
                    leitor.GetString(3),
                    leitor.GetString(4),
                    leitor.GetInt64(5)), cancellationToken),
            await LerListaAsync(conexao, """
                SELECT usuario, id, versao, tipo, descricao, categoria, centavos, data, meio, cartao, fixo, competencia
                FROM financeiro.transacoes
                ORDER BY usuario, data, id
                """,
                leitor => new TransacaoRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.GetInt64(2),
                    leitor.GetString(3),
                    leitor.GetString(4),
                    leitor.GetString(5),
                    leitor.GetInt64(6),
                    leitor.GetFieldValue<DateOnly>(7),
                    leitor.GetString(8),
                    leitor.IsDBNull(9) ? null : leitor.GetGuid(9),
                    leitor.IsDBNull(10) ? null : leitor.GetGuid(10),
                    leitor.IsDBNull(11) ? null : leitor.GetFieldValue<DateOnly>(11)), cancellationToken),
            await LerListaAsync(conexao, "SELECT usuario, chave, conteudo, id, versao, revisao FROM financeiro.recibos ORDER BY usuario, revisao",
                leitor => new ReciboRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.GetFieldValue<byte[]>(2),
                    leitor.GetGuid(3),
                    leitor.GetInt64(4),
                    leitor.GetInt64(5)), cancellationToken),
            await LerListaAsync(conexao, """
                SELECT usuario, id, geracao, revisao, criado, nome, versao, reserva, tentativas, proxima, concluido, falha
                FROM financeiro.outbox
                ORDER BY usuario, revisao
                """,
                leitor => new OutboxRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.GetGuid(2),
                    leitor.GetInt64(3),
                    leitor.GetFieldValue<DateTimeOffset>(4),
                    leitor.GetString(5),
                    leitor.GetInt32(6),
                    leitor.IsDBNull(7) ? null : leitor.GetGuid(7),
                    leitor.GetInt32(8),
                    leitor.IsDBNull(9) ? null : leitor.GetFieldValue<DateTimeOffset>(9),
                    leitor.IsDBNull(10) ? null : leitor.GetFieldValue<DateTimeOffset>(10),
                    leitor.IsDBNull(11) ? null : leitor.GetString(11)), cancellationToken),
            // Nunca exportar a coluna credencial (refresh tokens cifrados) no pacote de backup.
            await LerListaAsync(conexao, "SELECT id, usuario, referencia, atividade, expira, revogada, versao FROM privado.sessoes ORDER BY usuario, id",
                leitor => new SessaoRegistro(
                    leitor.GetGuid(0),
                    leitor.GetGuid(1),
                    leitor.IsDBNull(2) ? null : leitor.GetFieldValue<byte[]>(2),
                    leitor.GetFieldValue<DateTimeOffset>(3),
                    leitor.GetFieldValue<DateTimeOffset>(4),
                    leitor.GetBoolean(5),
                    leitor.GetInt64(6)), cancellationToken),
            await LerListaAsync(conexao, "SELECT usuario, ate FROM privado.revogacoes ORDER BY usuario",
                leitor => new RevogacaoRegistro(leitor.GetGuid(0), leitor.GetFieldValue<DateTimeOffset>(1)), cancellationToken));

    [SuppressMessage(
        "Security",
        "CA2100:Review SQL queries for security vulnerabilities",
        Justification = "Aceita exclusivamente consultas SQL literais internas de exportação administrativa.")]
    private static async Task<List<TItem>> LerListaAsync<TItem>(
        NpgsqlConnection conexao,
        string sql,
        Func<NpgsqlDataReader, TItem> mapear,
        CancellationToken cancellationToken)
    {
        var lista = new List<TItem>();
        await using var comando = new NpgsqlCommand(sql, conexao);
        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);

        while (await leitor.ReadAsync(cancellationToken))
        {
            lista.Add(mapear(leitor));
        }

        return lista;
    }

    private static async Task LimparTabelasCompletasAsync(
        NpgsqlConnection conexao,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand("""
            TRUNCATE TABLE
                financeiro.outbox,
                financeiro.recibos,
                financeiro.transacoes,
                financeiro.condicoes,
                financeiro.fixos,
                financeiro.planos,
                financeiro.cartoes,
                financeiro.revisoes,
                privado.sessoes,
                privado.revogacoes
            """, conexao);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task LimparTabelasDaContaAsync(
        NpgsqlConnection conexao,
        Guid usuario,
        CancellationToken cancellationToken)
    {
        string[] comandosDeLimpeza =
        [
            "DELETE FROM financeiro.outbox WHERE usuario = $1",
            "DELETE FROM financeiro.recibos WHERE usuario = $1",
            "DELETE FROM financeiro.transacoes WHERE usuario = $1",
            "DELETE FROM financeiro.condicoes WHERE usuario = $1",
            "DELETE FROM financeiro.fixos WHERE usuario = $1",
            "DELETE FROM financeiro.planos WHERE usuario = $1",
            "DELETE FROM financeiro.cartoes WHERE usuario = $1",
            "DELETE FROM financeiro.revisoes WHERE usuario = $1"
        ];

        foreach (var sql in comandosDeLimpeza)
        {
            await ExecutarAsync(conexao, sql, cancellationToken, usuario);
        }
    }

    private static async Task InserirDadosFinanceirosAsync(
        NpgsqlConnection conexao,
        SnapshotDeRecuperacao snapshot,
        Guid? filtroUsuario,
        CancellationToken cancellationToken)
    {
        foreach (var item in snapshot.Revisoes.Where(r => filtroUsuario is null || r.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, "INSERT INTO financeiro.revisoes (usuario, revisao, geracao) VALUES ($1, $2, $3)",
                cancellationToken, item.Usuario, item.Revisao, item.Geracao);
        }

        foreach (var item in snapshot.Cartoes.Where(c => filtroUsuario is null || c.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, """
                INSERT INTO financeiro.cartoes (usuario, id, versao, nome, limite_centavos, arquivado)
                VALUES ($1, $2, $3, $4, $5, $6)
                """, cancellationToken, item.Usuario, item.Id, item.Versao, item.Nome, item.LimiteCentavos, item.Arquivado);
        }

        foreach (var item in snapshot.Planos.Where(p => filtroUsuario is null || p.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, """
                INSERT INTO financeiro.planos (usuario, id, versao, renda, guardado, objetivo, percentual, nome)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                """, cancellationToken, item.Usuario, item.Id, item.Versao, item.Renda, item.Guardado, item.Objetivo, item.Percentual, item.Nome);
        }

        foreach (var item in snapshot.Fixos.Where(f => filtroUsuario is null || f.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, "INSERT INTO financeiro.fixos (usuario, id, versao, dia, fim) VALUES ($1, $2, $3, $4, $5)",
                cancellationToken, item.Usuario, item.Id, item.Versao, item.Dia, item.Fim);
        }

        foreach (var item in snapshot.Condicoes.Where(c => filtroUsuario is null || c.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, """
                INSERT INTO financeiro.condicoes (usuario, fixo, inicio, descricao, categoria, centavos)
                VALUES ($1, $2, $3, $4, $5, $6)
                """, cancellationToken, item.Usuario, item.Fixo, item.Inicio, item.Descricao, item.Categoria, item.Centavos);
        }

        foreach (var item in snapshot.Transacoes.Where(t => filtroUsuario is null || t.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, """
                INSERT INTO financeiro.transacoes
                    (usuario, id, versao, tipo, descricao, categoria, centavos, data, meio, cartao, fixo, competencia)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                """, cancellationToken,
                item.Usuario, item.Id, item.Versao, item.Tipo, item.Descricao, item.Categoria,
                item.Centavos, item.Data, item.Meio, item.Cartao, item.Fixo, item.Competencia);
        }

        foreach (var item in snapshot.Recibos.Where(r => filtroUsuario is null || r.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, """
                INSERT INTO financeiro.recibos (usuario, chave, conteudo, id, versao, revisao)
                VALUES ($1, $2, $3, $4, $5, $6)
                """, cancellationToken, item.Usuario, item.Chave, item.Conteudo, item.Id, item.Versao, item.Revisao);
        }

        foreach (var item in snapshot.Outbox.Where(o => filtroUsuario is null || o.Usuario == filtroUsuario))
        {
            await ExecutarAsync(conexao, """
                INSERT INTO financeiro.outbox
                    (usuario, id, geracao, revisao, criado, nome, versao, reserva, tentativas, proxima, concluido, falha)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                """, cancellationToken,
                item.Usuario, item.Id, item.Geracao, item.Revisao, item.Criado, item.Nome,
                item.Versao, item.Reserva, item.Tentativas, item.Proxima, item.Concluido, item.Falha);
        }
    }

    private static async Task InserirMetadadosDeSessaoAsync(
        NpgsqlConnection conexao,
        SnapshotDeRecuperacao snapshot,
        Guid? filtroUsuario,
        CancellationToken cancellationToken)
    {
        if (filtroUsuario is not null)
        {
            // Na restauração individual, preserva sessões existentes da tabela para revogá-las na sanitização sem ressuscitar antigas.
            return;
        }

        foreach (var revogacao in snapshot.Revogacoes)
        {
            await ExecutarAsync(conexao, """
                INSERT INTO privado.revogacoes (usuario, ate)
                VALUES ($1, $2)
                ON CONFLICT (usuario) DO UPDATE SET ate = greatest(privado.revogacoes.ate, excluded.ate)
                """, cancellationToken, revogacao.Usuario, revogacao.Ate);
        }

        foreach (var sessao in snapshot.Sessoes)
        {
            // Toda sessão restaurada nasce marcada como revogada e sem credencial cifrada (ADR-0010).
            await ExecutarAsync(conexao, """
                INSERT INTO privado.sessoes (id, usuario, referencia, credencial, atividade, expira, revogada, versao)
                VALUES ($1, $2, $3, NULL, $4, $5, true, $6)
                """, cancellationToken, sessao.Id, sessao.Usuario, sessao.Referencia, sessao.Atividade, sessao.Expira, sessao.Versao + 1);
        }
    }

    private static async Task<ResultadoDeRestauracao> SanitizarPosRestauracaoAsync(
        NpgsqlConnection conexao,
        Guid? filtroUsuario,
        CancellationToken cancellationToken)
    {
        var contasRestauradas = await ExecutarComContagemAsync(
            conexao,
            filtroUsuario is null
                ? "UPDATE financeiro.revisoes SET geracao = gen_random_uuid()"
                : "UPDATE financeiro.revisoes SET geracao = gen_random_uuid() WHERE usuario = $1",
            cancellationToken,
            filtroUsuario is null ? [] : [filtroUsuario.Value]);

        // Neutraliza eventos pendentes antigos para não republicar notificações de estado pré-incidente.
        var outboxNeutralizados = await ExecutarComContagemAsync(
            conexao,
            filtroUsuario is null
                ? "UPDATE financeiro.outbox SET proxima = NULL, reserva = NULL, concluido = COALESCE(concluido, now()) WHERE concluido IS NULL"
                : "UPDATE financeiro.outbox SET proxima = NULL, reserva = NULL, concluido = COALESCE(concluido, now()) WHERE usuario = $1 AND concluido IS NULL",
            cancellationToken,
            filtroUsuario is null ? [] : [filtroUsuario.Value]);

        // Aplica barreira de revogação global para todas as contas restauradas (impede Bearer e Web anteriores).
        if (filtroUsuario is null)
        {
            await ExecutarAsync(conexao, """
                INSERT INTO privado.revogacoes (usuario, ate)
                SELECT usuario, clock_timestamp()
                FROM (
                    SELECT usuario FROM financeiro.revisoes
                    UNION
                    SELECT usuario FROM privado.sessoes
                ) AS contas
                ON CONFLICT (usuario) DO UPDATE SET ate = greatest(privado.revogacoes.ate, excluded.ate)
                """, cancellationToken);
        }
        else
        {
            await ExecutarAsync(conexao, """
                INSERT INTO privado.revogacoes (usuario, ate)
                VALUES ($1, clock_timestamp())
                ON CONFLICT (usuario) DO UPDATE SET ate = greatest(privado.revogacoes.ate, excluded.ate)
                """, cancellationToken, filtroUsuario.Value);
        }

        var sessoesInvalidas = await ExecutarComContagemAsync(
            conexao,
            filtroUsuario is null
                ? "UPDATE privado.sessoes SET revogada = true, credencial = NULL, versao = versao + 1"
                : "UPDATE privado.sessoes SET revogada = true, credencial = NULL, versao = versao + 1 WHERE usuario = $1",
            cancellationToken,
            filtroUsuario is null ? [] : [filtroUsuario.Value]);

        return new ResultadoDeRestauracao(contasRestauradas, sessoesInvalidas, outboxNeutralizados);
    }

    [SuppressMessage(
        "Security",
        "CA2100:Review SQL queries for security vulnerabilities",
        Justification = "Aceita exclusivamente comandos SQL literais internos com valores vinculados via parâmetros Npgsql.")]
    private static async Task ExecutarAsync(
        NpgsqlConnection conexao,
        string sql,
        CancellationToken cancellationToken,
        params object?[] parametros)
    {
        await using var comando = new NpgsqlCommand(sql, conexao);
        foreach (var valor in parametros)
        {
            comando.Parameters.AddWithValue(valor ?? DBNull.Value);
        }

        await comando.ExecuteNonQueryAsync(cancellationToken);
    }

    [SuppressMessage(
        "Security",
        "CA2100:Review SQL queries for security vulnerabilities",
        Justification = "Aceita exclusivamente comandos SQL literais internos com valores vinculados via parâmetros Npgsql.")]
    private static async Task<int> ExecutarComContagemAsync(
        NpgsqlConnection conexao,
        string sql,
        CancellationToken cancellationToken,
        params object?[] parametros)
    {
        await using var comando = new NpgsqlCommand(sql, conexao);
        foreach (var valor in parametros)
        {
            comando.Parameters.AddWithValue(valor ?? DBNull.Value);
        }

        return await comando.ExecuteNonQueryAsync(cancellationToken);
    }
}
