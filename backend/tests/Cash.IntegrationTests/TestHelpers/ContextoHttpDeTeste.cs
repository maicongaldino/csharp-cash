using System.Security.Cryptography;
using System.Text;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

namespace Cash.IntegrationTests.TestHelpers;

/// <summary>
/// Centraliza a criação de hosts ASP.NET Core de teste, chaves RSA sintéticas e tokens JWT para os cenários HTTP e SignalR.
/// </summary>
internal sealed class ContextoHttpDeTeste : IDisposable
{
    public const string EmissorPadrao = "https://auth.example.invalid/auth/v1";

    private readonly RSA _rsa = RSA.Create(2048);

    public ContextoHttpDeTeste(Identidade? pessoa = null)
    {
        Pessoa = pessoa ?? new Identidade(Guid.NewGuid(), Guid.NewGuid());
        ChaveAssinatura = new RsaSecurityKey(_rsa);
        CookieOpaco = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));
        ProvaProxy = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    }

    public Identidade Pessoa
    {
        get;
    }

    public RsaSecurityKey ChaveAssinatura
    {
        get;
    }

    public string CookieOpaco
    {
        get;
    }

    public string ProvaProxy
    {
        get;
    }

    public byte[] HashCookieOpaco => SHA256.HashData(Encoding.UTF8.GetBytes(CookieOpaco));

    /// <summary>
    /// Cria uma fábrica de aplicação em ambiente <c>Testing</c> com JWKS estático e serviços opcionais sobrescritos.
    /// </summary>
    public WebApplicationFactory<Program> CriarHost(
        bool sessaoIndisponivel = false,
        Action<IWebHostBuilder>? configurar = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(host =>
        {
            host.UseEnvironment("Testing");
            host.UseSetting("Auth:Issuer", EmissorPadrao);
            host.UseSetting("Auth:PublicKey", "publica-sintetica");
            host.UseSetting("Auth:Proxy", ProvaProxy);
            host.ConfigureServices(servicos =>
            {
                servicos.AddDataProtection().UseEphemeralDataProtectionProvider();
                servicos.AddSingleton<ISessaoRepository>(
                    new SessaoRepositoryStub(Pessoa, CookieOpaco) { Indisponivel = sessaoIndisponivel });
                servicos.AddSingleton<IPerfilRepository>(new PerfilRepositoryStub());
                servicos.PostConfigure<JwtBearerOptions>("Bearer", opcoes =>
                {
                    var oidc = new OpenIdConnectConfiguration { Issuer = EmissorPadrao };
                    oidc.SigningKeys.Add(ChaveAssinatura);
                    opcoes.ConfigurationManager = new StaticConfigurationManager<OpenIdConnectConfiguration>(oidc);
                });
            });

            configurar?.Invoke(host);
        });

    /// <summary>Gera um JWT assinado com a chave e identidade especificadas para testar regras de validade e ambiente.</summary>
    public string GerarTokenBearer(
        SecurityKey? chave = null,
        Identidade? identidade = null,
        string emissor = EmissorPadrao,
        int minutosValidade = 5,
        string audiencia = "authenticated",
        int diferencaEmissaoSegundos = 0,
        int duracaoExtraSegundos = 0)
    {
        var titular = identidade ?? Pessoa;
        var emissao = DateTime.UtcNow.AddSeconds(diferencaEmissaoSegundos);

        return new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor {
            Issuer = emissor,
            Audience = audiencia,
            IssuedAt = emissao.AddSeconds(-duracaoExtraSegundos),
            Expires = emissao.AddMinutes(minutosValidade),
            NotBefore = DateTime.UtcNow.AddHours(-1),
            SigningCredentials = new SigningCredentials(chave ?? ChaveAssinatura, SecurityAlgorithms.RsaSha256),
            Claims = new Dictionary<string, object> {
                ["sub"] = titular.Usuario.ToString(),
                ["session_id"] = titular.Sessao.ToString()
            }
        });
    }

    public void Dispose() => _rsa.Dispose();

    private sealed class SessaoRepositoryStub(Identidade pessoa, string cookie) : ISessaoRepository
    {
        private bool _encerrada;

        public bool Indisponivel
        {
            get; set;
        }

        public Task<Identidade?> ConsultarPorBearerAsync(Identidade identidade, CancellationToken cancellationToken)
        {
            if (Indisponivel)
            {
                throw new NpgsqlException("indisponível");
            }

            return Task.FromResult(identidade == pessoa && !_encerrada ? pessoa : null);
        }

        public Task<Identidade?> ConsultarPorHashCookieAsync(byte[] hashReferencia, CancellationToken cancellationToken)
        {
            if (Indisponivel)
            {
                throw new NpgsqlException("indisponível");
            }

            var hashEsperado = SHA256.HashData(Encoding.UTF8.GetBytes(cookie));
            var corresponde = hashReferencia.SequenceEqual(hashEsperado);
            return Task.FromResult(corresponde && !_encerrada ? pessoa : null);
        }

        public Task RevogarAsync(Identidade identidade, bool todas, CancellationToken cancellationToken)
        {
            _encerrada = identidade == pessoa;
            return Task.CompletedTask;
        }

        public Task ExcluirDadosUsuarioAsync(Guid usuario, CancellationToken cancellationToken)
        {
            if (usuario == pessoa.Usuario)
            {
                _encerrada = true;
            }
            return Task.CompletedTask;
        }
    }

    private sealed class PerfilRepositoryStub : IPerfilRepository
    {
        private readonly Dictionary<Guid, (string Nome, bool NomeManual, string? FotoUrl, bool FotoManual)> _perfis = [];

        public Task<string?> ConsultarNomeAsync(Guid usuario, CancellationToken cancellationToken) =>
            Task.FromResult(_perfis.TryGetValue(usuario, out var perfil) && !string.IsNullOrWhiteSpace(perfil.Nome)
                ? perfil.Nome
                : null);

        public Task<PerfilConta> ConsultarPerfilAsync(Guid usuario, CancellationToken cancellationToken)
        {
            if (!_perfis.TryGetValue(usuario, out var perfil))
            {
                return Task.FromResult(new PerfilConta(null, null));
            }

            var nome = string.IsNullOrWhiteSpace(perfil.Nome) ? null : perfil.Nome;
            return Task.FromResult(new PerfilConta(nome, perfil.FotoUrl));
        }

        public Task SincronizarNomeInicialAsync(Guid usuario, string nome, CancellationToken cancellationToken)
        {
            var existe = _perfis.TryGetValue(usuario, out var atual);
            if (existe && (atual.NomeManual || !string.IsNullOrWhiteSpace(atual.Nome)))
            {
                return Task.CompletedTask;
            }

            var sugestao = PoliticaNomeUsuario.ExtrairSugestao(nome);
            if (sugestao is not null)
            {
                _perfis[usuario] = (sugestao, false, existe ? atual.FotoUrl : null, existe && atual.FotoManual);
            }

            return Task.CompletedTask;
        }

        public Task SalvarNomeAsync(Guid usuario, string? nome, CancellationToken cancellationToken)
        {
            if (!PoliticaNomeUsuario.TentarNormalizar(nome, out var normalizado))
            {
                throw new ArgumentException("Nome inválido.", nameof(nome));
            }

            var existe = _perfis.TryGetValue(usuario, out var atual);
            _perfis[usuario] = (normalizado ?? string.Empty, true, existe ? atual.FotoUrl : null, existe && atual.FotoManual);
            return Task.CompletedTask;
        }

        public Task SincronizarFotoInicialAsync(Guid usuario, string fotoUrl, CancellationToken cancellationToken)
        {
            var existe = _perfis.TryGetValue(usuario, out var atual);
            if (existe && atual.FotoManual)
            {
                return Task.CompletedTask;
            }

            var normalizada = PoliticaFotoUsuario.Normalizar(fotoUrl);
            if (normalizada is not null)
            {
                _perfis[usuario] = (existe ? atual.Nome : string.Empty, existe && atual.NomeManual, normalizada, false);
            }

            return Task.CompletedTask;
        }

        public Task SalvarFotoAsync(Guid usuario, string fotoUrl, CancellationToken cancellationToken)
        {
            var normalizada = PoliticaFotoUsuario.Normalizar(fotoUrl)
                ?? throw new ArgumentException("Foto inválida.", nameof(fotoUrl));

            var existe = _perfis.TryGetValue(usuario, out var atual);
            _perfis[usuario] = (existe ? atual.Nome : string.Empty, existe && atual.NomeManual, normalizada, true);
            return Task.CompletedTask;
        }

        public Task RemoverFotoAsync(Guid usuario, CancellationToken cancellationToken)
        {
            var existe = _perfis.TryGetValue(usuario, out var atual);
            _perfis[usuario] = (existe ? atual.Nome : string.Empty, existe && atual.NomeManual, null, true);
            return Task.CompletedTask;
        }
    }
}
