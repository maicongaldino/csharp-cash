using Microsoft.Extensions.Caching.Memory;

namespace Cash.Api.Authentication;

/// <summary>
/// Rastreia falhas consecutivas de login por e-mail normalizado e IP confiável para exigir CAPTCHA adaptativo sem fricção inicial.
/// </summary>
public sealed class ControleTentativasLogin(IConfiguration configuracao) : IDisposable
{
    private const int LimitePadraoEmail = 2;
    private const int LimitePadraoIp = 5;
    private static readonly TimeSpan JanelaExpiracao = TimeSpan.FromMinutes(15);

    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 20_000 });
    private readonly Lock _controle = new();

    private int LimiteEmail => Math.Max(1, configuracao.GetValue<int?>("Turnstile:TentativasAntesDoDesafio") ?? LimitePadraoEmail);
    private int LimiteIp => Math.Max(1, configuracao.GetValue<int?>("Turnstile:TentativasPorIpAntesDoDesafio") ?? LimitePadraoIp);

    /// <summary>Indica se a tentativa atual exige validação de CAPTCHA com base nas falhas recentes.</summary>
    public bool ExigeCaptcha(string emailNormalizado, string? ipCliente)
    {
        lock (_controle)
        {
            if (ConsultarTotal("email:" + emailNormalizado) >= LimiteEmail)
            {
                return true;
            }

            return !string.IsNullOrWhiteSpace(ipCliente)
                && ConsultarTotal("ip:" + ipCliente) >= LimiteIp;
        }
    }

    /// <summary>Registra uma falha de credenciais e retorna se o desafio CAPTCHA passou a ser obrigatório.</summary>
    public bool RegistrarFalha(string emailNormalizado, string? ipCliente)
    {
        lock (_controle)
        {
            var falhasEmail = Incrementar("email:" + emailNormalizado);
            var falhasIp = !string.IsNullOrWhiteSpace(ipCliente) ? Incrementar("ip:" + ipCliente) : 0;

            return falhasEmail >= LimiteEmail || falhasIp >= LimiteIp;
        }
    }

    /// <summary>Limpa o contador de falhas do e-mail após autenticação bem-sucedida.</summary>
    public void LimparSucesso(string emailNormalizado)
    {
        lock (_controle)
        {
            _cache.Remove("email:" + emailNormalizado);
        }
    }

    private int ConsultarTotal(string chave) =>
        _cache.TryGetValue(chave, out Contador? contador) && contador is not null
            ? contador.Total
            : 0;

    private int Incrementar(string chave)
    {
        if (!_cache.TryGetValue(chave, out Contador? contador) || contador is null)
        {
            contador = new Contador();
            _cache.Set(chave, contador, new MemoryCacheEntryOptions {
                Size = 1,
                AbsoluteExpirationRelativeToNow = JanelaExpiracao
            });
        }

        return ++contador.Total;
    }

    private sealed class Contador
    {
        internal int Total
        {
            get; set;
        }
    }

    /// <inheritdoc/>
    public void Dispose() => _cache.Dispose();
}
