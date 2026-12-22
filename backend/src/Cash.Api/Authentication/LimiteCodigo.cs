using Microsoft.Extensions.Caching.Memory;

namespace Cash.Api.Authentication;

/// <summary>Camada local limitada, complementar aos limites persistentes do provedor.</summary>
internal sealed class LimiteCodigo : IDisposable
{
    private readonly MemoryCache _cache = new(new MemoryCacheOptions { SizeLimit = 10000 });
    private readonly Lock _controle = new();

    internal bool Permitir(string email, bool tentativa)
    {
        var chave = (email.ToUpperInvariant(), tentativa);
        lock (_controle)
        {
            if (!_cache.TryGetValue(chave, out Contador? contador) || contador is null)
            {
                contador = new Contador();
                _cache.Set(chave, contador, new MemoryCacheEntryOptions {
                    Size = 1,
                    AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(tentativa ? 10 : 1)
                });
                if (!_cache.TryGetValue(chave, out _))
                {
                    return false;
                }
            }
            return ++contador.Total <= (tentativa ? 5 : 1);
        }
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
