namespace Cash.Infrastructure.Recovery;

/// <summary>
/// Fotografia transacional consistente das tabelas financeiras e de sessões para exportação cifrada e restauração isolada.
/// </summary>
public sealed record SnapshotDeRecuperacao(
    IReadOnlyList<RevisaoRegistro> Revisoes,
    IReadOnlyList<CartaoRegistro> Cartoes,
    IReadOnlyList<PlanoRegistro> Planos,
    IReadOnlyList<FixoRegistro> Fixos,
    IReadOnlyList<CondicaoRegistro> Condicoes,
    IReadOnlyList<TransacaoRegistro> Transacoes,
    IReadOnlyList<ReciboRegistro> Recibos,
    IReadOnlyList<OutboxRegistro> Outbox,
    IReadOnlyList<SessaoRegistro> Sessoes,
    IReadOnlyList<RevogacaoRegistro> Revogacoes)
{
    /// <summary>Contagens por tabela registradas no manifesto autenticado para conferência pós-restauração.</summary>
    public IReadOnlyDictionary<string, int> Contagens() => new Dictionary<string, int> {
        ["financeiro.revisoes"] = Revisoes.Count,
        ["financeiro.cartoes"] = Cartoes.Count,
        ["financeiro.planos"] = Planos.Count,
        ["financeiro.fixos"] = Fixos.Count,
        ["financeiro.condicoes"] = Condicoes.Count,
        ["financeiro.transacoes"] = Transacoes.Count,
        ["financeiro.recibos"] = Recibos.Count,
        ["financeiro.outbox"] = Outbox.Count,
        ["privado.sessoes"] = Sessoes.Count,
        ["privado.revogacoes"] = Revogacoes.Count
    };
}

/// <summary>Registro serializável de <c>financeiro.revisoes</c>.</summary>
public sealed record RevisaoRegistro(Guid Usuario, long Revisao, Guid Geracao);

/// <summary>Registro serializável de <c>financeiro.cartoes</c>.</summary>
public sealed record CartaoRegistro(Guid Usuario, Guid Id, long Versao, string Nome, long? LimiteCentavos, bool Arquivado);

/// <summary>Registro serializável de <c>financeiro.planos</c>.</summary>
public sealed record PlanoRegistro(
    Guid Usuario,
    Guid Id,
    long Versao,
    long Renda,
    long Guardado,
    long Objetivo,
    decimal Percentual,
    string Nome);

/// <summary>Registro serializável de <c>financeiro.fixos</c>.</summary>
public sealed record FixoRegistro(Guid Usuario, Guid Id, long Versao, short Dia, DateOnly? Fim);

/// <summary>Registro serializável de <c>financeiro.condicoes</c>.</summary>
public sealed record CondicaoRegistro(
    Guid Usuario,
    Guid Fixo,
    DateOnly Inicio,
    string Descricao,
    string Categoria,
    long Centavos);

/// <summary>Registro serializável de <c>financeiro.transacoes</c>.</summary>
public sealed record TransacaoRegistro(
    Guid Usuario,
    Guid Id,
    long Versao,
    string Tipo,
    string Descricao,
    string Categoria,
    long Centavos,
    DateOnly Data,
    string Meio,
    Guid? Cartao,
    Guid? Fixo,
    DateOnly? Competencia);

/// <summary>Registro serializável de <c>financeiro.recibos</c>.</summary>
public sealed record ReciboRegistro(
    Guid Usuario,
    Guid Chave,
    byte[] Conteudo,
    Guid Id,
    long Versao,
    long Revisao);

/// <summary>Registro serializável de <c>financeiro.outbox</c>.</summary>
public sealed record OutboxRegistro(
    Guid Usuario,
    Guid Id,
    Guid Geracao,
    long Revisao,
    DateTimeOffset Criado,
    string Nome,
    int Versao,
    Guid? Reserva,
    int Tentativas,
    DateTimeOffset? Proxima,
    DateTimeOffset? Concluido,
    string? Falha);

/// <summary>
/// Registro serializável de <c>privado.sessoes</c>.
/// Preserva apenas metadados administrativos; a credencial cifrada nunca é reativada após restauração.
/// </summary>
public sealed record SessaoRegistro(
    Guid Id,
    Guid Usuario,
    byte[]? Referencia,
    DateTimeOffset Atividade,
    DateTimeOffset Expira,
    bool Revogada,
    long Versao);

/// <summary>Registro serializável de <c>privado.revogacoes</c>.</summary>
public sealed record RevogacaoRegistro(Guid Usuario, DateTimeOffset Ate);
