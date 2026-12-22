using System.Security.Cryptography.X509Certificates;
using System.Xml.Linq;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.Extensions.Options;

namespace Cash.Api.Configurations;

/// <summary>
/// Configura persistência durável (PostgreSQL por padrão ou diretório explícito) e proteção por certificado das chaves de Data Protection fora do ambiente de testes.
/// </summary>
internal static class ProtecaoDeDadosConfiguration
{
    /// <summary>
    /// Configura chaves de Data Protection isoladas por ambiente e cifradas por certificado X.509 em ambientes reais.
    /// </summary>
    internal static void ConfigurarProtecaoDeDados(this WebApplicationBuilder builder)
    {
        if (builder.Environment.IsEnvironment("Testing"))
        {
            return;
        }

        var diretorioChaves = builder.Configuration["Chaves:Pasta"];

        var caminhoCertificado = builder.Configuration["Chaves:Certificado"]
            ?? throw new InvalidOperationException("Certificado obrigatório.");

        var caminhoChavePrivada = builder.Configuration["Chaves:Privada"]
            ?? throw new InvalidOperationException("Chave privada obrigatória.");

        var certificadoAtual = X509Certificate2.CreateFromPemFile(caminhoCertificado, caminhoChavePrivada);
        var certificadosLeitura = CarregarCertificadosDeLeitura(builder.Configuration, certificadoAtual);

        var protecao = builder.Services
            .AddDataProtection()
            .SetApplicationName("Cash-" + builder.Environment.EnvironmentName)
            .ProtectKeysWithCertificate(certificadoAtual)
            .UnprotectKeysWithAnyCertificate(certificadosLeitura);

        if (!string.IsNullOrWhiteSpace(diretorioChaves))
        {
            protecao.PersistKeysToFileSystem(new DirectoryInfo(diretorioChaves));
            return;
        }

        builder.Services.AddSingleton<IConfigureOptions<KeyManagementOptions>>(provedor =>
            new ConfigureOptions<KeyManagementOptions>(opcoes =>
                opcoes.XmlRepository = new RepositorioXmlProtecaoDados(
                    provedor.GetRequiredService<IChavesProtecaoDadosRepository>())));
    }

    private sealed class RepositorioXmlProtecaoDados(IChavesProtecaoDadosRepository repositorio) : IXmlRepository
    {
        public IReadOnlyCollection<XElement> GetAllElements() =>
            repositorio.ListarXml().Select(XElement.Parse).ToList();

        public void StoreElement(XElement element, string friendlyName) =>
            repositorio.SalvarXml(friendlyName, element.ToString(SaveOptions.DisableFormatting));
    }

    private static X509Certificate2[] CarregarCertificadosDeLeitura(
        ConfigurationManager configuracao,
        X509Certificate2 certificadoAtual)
    {
        var certificadoAnterior = configuracao["Chaves:CertificadoAnterior"];
        var chaveAnterior = configuracao["Chaves:PrivadaAnterior"];

        if (string.IsNullOrWhiteSpace(certificadoAnterior) && string.IsNullOrWhiteSpace(chaveAnterior))
        {
            return [certificadoAtual];
        }

        if (string.IsNullOrWhiteSpace(certificadoAnterior) || string.IsNullOrWhiteSpace(chaveAnterior))
        {
            throw new InvalidOperationException("Certificado e chave privada anteriores devem ser informados em conjunto.");
        }

        return
        [
            certificadoAtual,
            X509Certificate2.CreateFromPemFile(certificadoAnterior, chaveAnterior)
        ];
    }
}
