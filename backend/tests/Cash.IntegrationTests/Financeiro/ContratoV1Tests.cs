using System.Text.Json.Nodes;
using Cash.IntegrationTests.TestHelpers;
using Xunit;

namespace Cash.IntegrationTests.Financeiro;

/// <summary>
/// Valida que o comparador de compatibilidade do contrato OpenAPI v1 detecta alterações incompatíveis.
/// </summary>
public sealed class ContratoV1Tests
{
    [Fact]
    public void Compativel_DeveAceitarPropriedadeOpcionalERejeitarQuebrasNaMesmaVersao()
    {
        var original = ContratoOpenApiHelper.Ler("openapi-v1.json")["components"]!["schemas"]!["NovaTransacao"]!;

        var comPropriedadeOpcional = original.DeepClone();
        comPropriedadeOpcional["properties"]!["nova"] = new JsonObject { ["type"] = "string" };
        Assert.True(ContratoOpenApiHelper.Compativel(original, comPropriedadeOpcional));

        comPropriedadeOpcional["required"]!.AsArray().Add("data");
        Assert.False(ContratoOpenApiHelper.Compativel(original, comPropriedadeOpcional));

        var semCampoObrigatorio = original.DeepClone();
        semCampoObrigatorio["properties"]!.AsObject().Remove("id");
        Assert.False(ContratoOpenApiHelper.Compativel(original, semCampoObrigatorio));

        var comCampoRenomeado = original.DeepClone();
        var propriedades = comCampoRenomeado["properties"]!.AsObject();
        propriedades["reais"] = propriedades["centavos"]!.DeepClone();
        propriedades.Remove("centavos");
        Assert.False(ContratoOpenApiHelper.Compativel(original, comCampoRenomeado));
    }
}
