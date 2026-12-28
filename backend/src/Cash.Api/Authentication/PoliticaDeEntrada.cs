using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Cash.Api.Authentication;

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

    /// <summary>Nome do cookie HttpOnly temporário usado para proteger o fluxo OAuth PKCE/state.</summary>
    public const string CookieOAuth = "__Host-cash-oauth";

    /// <summary>Nome do cabeçalho que transporta a prova de confiança do proxy de mesma origem.</summary>
    public const string CabecalhoProxy = "X-Cash-Proxy";

    /// <summary>Nome do cabeçalho preenchido exclusivamente pelo proxy confiável com o IP de origem do cliente.</summary>
    public const string CabecalhoIpCliente = "X-Cash-Client-Ip";

    private static readonly string[] RotasRetornoPermitidas =
    [
        "/dashboard",
        "/fixos",
        "/transacoes",
        "/carteira",
        "/planejamento",
        "/configuracoes"
    ];

    private const int TamanhoMinimoProvaProxy = 32;
    private static readonly TimeSpan ToleranciaEmissao = TimeSpan.FromMinutes(2);
    private static readonly TimeSpan DuracaoMaximaToken = TimeSpan.FromHours(1);

    /// <summary>
    /// Valida que o JWT pertence ao emissor do ambiente e possui duração assinada dentro do limite de uma hora.
    /// </summary>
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
    /// Compara em tempo constante a prova enviada pelo proxy Web com o segredo atual (<c>Auth:Proxy</c>)
    /// ou com o segredo em rotação (<c>Auth:ProxyAnterior</c>).
    /// </summary>
    public static bool ProxyValido(HttpRequest request, IConfiguration configuracao)
    {
        var provaRecebida = request.Headers[CabecalhoProxy].ToString();
        if (provaRecebida.Length < TamanhoMinimoProvaProxy)
        {
            return false;
        }

        var bytesRecebidos = Encoding.UTF8.GetBytes(provaRecebida);
        var correspondeAtual = CorrespondeSegredo(bytesRecebidos, configuracao["Auth:Proxy"]);
        var correspondeAnterior = CorrespondeSegredo(bytesRecebidos, configuracao["Auth:ProxyAnterior"]);

        return correspondeAtual || correspondeAnterior;
    }

    private static bool CorrespondeSegredo(byte[] bytesRecebidos, string? segredoEsperado) =>
        segredoEsperado is { Length: >= TamanhoMinimoProvaProxy }
        && CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(segredoEsperado),
            bytesRecebidos);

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

    /// <summary>
    /// Obtém o IP do cliente encaminhado pelo proxy confiável, descartando qualquer valor fora de requisições com prova válida.
    /// </summary>
    public static string? ObterIpClienteConfiavel(HttpRequest request, IConfiguration configuracao)
    {
        if (!ProxyValido(request, configuracao))
        {
            return null;
        }

        var ip = request.Headers[CabecalhoIpCliente].ToString().Trim();
        if (string.IsNullOrEmpty(ip) || ip.Length > 64 || ip.Any(char.IsControl))
        {
            return null;
        }

        return ip;
    }

    /// <summary>
    /// Valida que o caminho de retorno pós-login pertence a uma rota interna segura da aplicação, prevenindo open redirect.
    /// </summary>
    public static string ValidarRetornoInterno(string? retorno)
    {
        if (string.IsNullOrWhiteSpace(retorno))
        {
            return "/dashboard";
        }

        var caminho = retorno.Trim();
        if (caminho.Length > 128
            || !caminho.StartsWith('/')
            || caminho.StartsWith("//", StringComparison.Ordinal)
            || caminho.Contains('\\', StringComparison.Ordinal)
            || caminho.Contains("..", StringComparison.Ordinal)
            || caminho.Contains('?', StringComparison.Ordinal)
            || caminho.Contains('#', StringComparison.Ordinal)
            || caminho.Any(char.IsControl))
        {
            return "/dashboard";
        }

        return RotasRetornoPermitidas.Any(prefixo =>
            string.Equals(caminho, prefixo, StringComparison.OrdinalIgnoreCase)
            || caminho.StartsWith(prefixo + "/", StringComparison.OrdinalIgnoreCase))
            ? caminho
            : "/dashboard";
    }
}
