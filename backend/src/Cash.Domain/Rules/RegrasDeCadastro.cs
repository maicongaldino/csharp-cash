using Cash.Domain.Exceptions;

namespace Cash.Domain.Rules;

/// <summary>
/// Validações comuns a cartões, recorrências, planejamento e lançamentos.
/// </summary>
public static class RegrasDeCadastro
{
    private const char ByteOrderMark = '\uFEFF';

    /// <summary>
    /// Valida que o identificador não é vazio e que a versão esperada está em um intervalo evoluível.
    /// </summary>
    /// <param name="id">Identificador estável do registro.</param>
    /// <param name="versao">Versão esperada pelo cliente (zero para criação).</param>
    /// <exception cref="RegraInvalidaException">Quando o identificador é vazio ou a versão não pode ser incrementada.</exception>
    public static void ValidarRegistro(Guid id, long versao)
    {
        if (id == Guid.Empty || versao is < 0 or long.MaxValue)
        {
            throw new RegraInvalidaException("Identificador ou versão esperada inválidos.");
        }
    }

    /// <summary>
    /// Valida nomes e descrições contando runas Unicode, proibindo caracteres de controle, espaços externos e BOM.
    /// </summary>
    /// <param name="nome">Texto a validar.</param>
    /// <param name="maximoRunas">Quantidade máxima de runas Unicode permitida.</param>
    /// <param name="opcional">Quando <see langword="true"/>, permite texto vazio.</param>
    /// <exception cref="RegraInvalidaException">Quando o texto viola qualquer restrição de conteúdo ou tamanho.</exception>
    public static void ValidarNome(string nome, int maximoRunas, bool opcional = false)
    {
        if (nome is null)
        {
            throw new RegraInvalidaException("O texto informado não pode ser nulo.");
        }

        if (!opcional && string.IsNullOrWhiteSpace(nome))
        {
            throw new RegraInvalidaException("O texto obrigatório não pode ser vazio.");
        }

        var excedeTamanho = nome.EnumerateRunes().Count() > maximoRunas;
        var contemControle = nome.Any(char.IsControl);
        var possuiEspacosNasExtremidades = nome != nome.Trim();
        var possuiBomNasExtremidades = nome.StartsWith(ByteOrderMark) || nome.EndsWith(ByteOrderMark);

        if (excedeTamanho || contemControle || possuiEspacosNasExtremidades || possuiBomNasExtremidades)
        {
            throw new RegraInvalidaException("O texto informado contém caracteres ou tamanho inválidos.");
        }
    }

    /// <summary>
    /// Valida que a categoria pertence ao catálogo canônico de nove categorias do produto.
    /// </summary>
    /// <param name="categoria">Nome da categoria financeira.</param>
    /// <exception cref="RegraInvalidaException">Quando a categoria não faz parte do conjunto permitido.</exception>
    public static void ValidarCategoria(string categoria)
    {
        var valida = categoria is
            "Alimentacao" or
            "Transporte" or
            "Lazer" or
            "Saude" or
            "Casa" or
            "Educacao" or
            "Streaming" or
            "Outros" or
            "Geral";

        if (!valida)
        {
            throw new RegraInvalidaException("A categoria informada não pertence ao catálogo suportado.");
        }
    }
}
