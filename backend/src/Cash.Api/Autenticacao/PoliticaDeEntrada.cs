using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Cash.Api.Autenticacao;

/// <summary>
/// Centraliza constantes e regras de validação de entrada para os esquemas híbridos Web (cookie + proxy) e Bearer.
/// </summary>
public static class PoliticaDeEntrada
{
    /// <summary>Nome do esquema de autenticação roteador que seleciona Web ou Bearer.</summary>
    public const string EsquemaEntrada = "Entrada";

    /// <summary>Nome do esquema de autenticação Web por cookie opaco.</summary>
    public const string EsquemaWeb = "Web";

    /// <summary>Nome do esquema de autenticação Bearer para clientes nativos.</summary>
    public const string EsquemaBearer = "Bearer";

    /// <summary>Nome do cookie HttpOnly de sessão Web protegido pelo prefixo <c>__Host-</c>.</summary>
    public const string CookieSessao = "__Host-cash-session";

    /// <summary>Nome do cabeçalho que transporta a prova de confiança do proxy de mesma origem.</summary>
    public const string CabecalhoProxy = "X-Cash-Proxy";

    private const int TamanhoMinimoProvaProxy = 32;
    private static readonly TimeSpan ToleranciaEmissao = TimeSpan.FromMinutes(2);
    private static readonly TimeSpan DuracaoMaximaToken = TimeSpan.FromHours(1);

    /// <summary>
    /// Valida que o JWT pertence ao emissor do ambiente e possui duração assinada dentro do limite de uma hora.
    /// </summary>
    /// <param name="token">Token de segurança validado pelo handler JWT.</param>
    /// <param name="emissorEsperado">URL do emissor configurado para o ambiente atual.</param>
    /// <returns><see langword="true"/> quando emissor, vigência e duração assinada são válidos.</returns>
    public static bool TokenDoAmbiente(SecurityToken token, string? emissorEsperado)
    {
        if (token is not JsonWebToken jwt
            || string.IsNullOrWhiteSpace(emissorEsperado)
            || jwt.Issuer != emissorEsperado)
        {
            return false;
        }

        // A tolerância de 2 minutos aplica-se apenas ao carimbo de emissão (iat); exp e nbf permanecem sem folga.
        var agora = DateTime.UtcNow;
        var emissaoValida = jwt.IssuedAt <= agora.Add(ToleranciaEmissao);
        var vigenciaValida = jwt.ValidFrom <= agora && jwt.ValidTo > agora;
        var duracaoValida = jwt.ValidTo > jwt.IssuedAt && jwt.ValidTo - jwt.IssuedAt <= DuracaoMaximaToken;

        return emissaoValida && vigenciaValida && duracaoValida;
    }

    /// <summary>
    /// Compara em tempo constante a prova enviada pelo proxy Web com o segredo configurado no ambiente.
    /// </summary>
    public static bool ProxyValido(HttpRequest request, IConfiguration configuracao)
    {
        if (configuracao["Auth:Proxy"] is not { Length: >= TamanhoMinimoProvaProxy } provaEsperada)
        {
            return false;
        }

        var provaRecebida = request.Headers[CabecalhoProxy].ToString();
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(provaEsperada),
            Encoding.UTF8.GetBytes(provaRecebida));
    }

    /// <summary>Determina o esquema de autenticação aplicável à requisição com base na presença do cookie de sessão.</summary>
    public static string Esquema(HttpRequest request) =>
        request.Cookies.ContainsKey(CookieSessao) ? EsquemaWeb : EsquemaBearer;

    /// <summary>
    /// Detecta credenciais ambíguas ou proibidas (token na query string, múltiplos cabeçalhos Authorization ou mistura Web + Bearer).
    /// </summary>
    public static bool Ambigua(HttpRequest request) =>
        request.Query.ContainsKey("access_token")
        || request.Headers.Authorization.Count > 1
        || (request.Headers.ContainsKey("Authorization") && Esquema(request) == EsquemaWeb);
}
