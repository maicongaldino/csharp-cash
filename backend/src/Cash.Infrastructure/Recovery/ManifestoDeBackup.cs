namespace Cash.Infrastructure.Recovery;

/// <summary>
/// Metadados autenticados de uma cópia de segurança externa cifrada, sem dados financeiros nem segredos.
/// </summary>
public sealed record ManifestoDeBackup(
    int VersaoFormato,
    string ChaveId,
    DateTimeOffset CriadoEmUtc,
    string UltimaMigration,
    string Sha256ConteudoClaro,
    IReadOnlyDictionary<string, int> ContagensPorTabela);
