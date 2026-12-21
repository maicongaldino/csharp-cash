using Cash.Domain.Exceptions;

namespace Cash.Application.Contratos.Exceptions;

/// <summary>
/// Expõe classificação de violações de domínio à camada de API sem acoplar a API diretamente ao assembly de domínio.
/// </summary>
public static class FalhasFinanceiras
{
    /// <summary>Indica se a exceção representa violação de regra financeira traduzível para HTTP 422.</summary>
    /// <param name="erro">Exceção capturada durante a execução de um caso de uso.</param>
    /// <returns><see langword="true"/> quando o erro corresponde a <see cref="RegraInvalidaException"/>.</returns>
    public static bool RegraViolada(Exception erro) => erro is RegraInvalidaException;
}
