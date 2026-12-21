using System.Security.Cryptography.X509Certificates;
using Microsoft.AspNetCore.DataProtection;

namespace Cash.Api.Configurations;

/// <summary>
/// Configura persistência durável e proteção por certificado das chaves de Data Protection fora do ambiente de testes.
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

        var diretorioChaves = builder.Configuration["Chaves:Pasta"]
            ?? throw new InvalidOperationException("Diretório de chaves obrigatório.");

        var caminhoCertificado = builder.Configuration["Chaves:Certificado"]
            ?? throw new InvalidOperationException("Certificado obrigatório.");

        var caminhoChavePrivada = builder.Configuration["Chaves:Privada"]
            ?? throw new InvalidOperationException("Chave privada obrigatória.");

        var certificado = X509Certificate2.CreateFromPemFile(caminhoCertificado, caminhoChavePrivada);

        builder.Services
            .AddDataProtection()
            .SetApplicationName("Cash-" + builder.Environment.EnvironmentName)
            .PersistKeysToFileSystem(new DirectoryInfo(diretorioChaves))
            .ProtectKeysWithCertificate(certificado)
            .UnprotectKeysWithAnyCertificate(certificado);
    }
}
