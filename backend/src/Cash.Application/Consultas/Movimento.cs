namespace Cash.Application.Consultas;

/// <summary>
/// Projeção de leitura de um lançamento financeiro no histórico da conta.
/// </summary>
public sealed record Movimento(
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
