using System.Text.Json.Nodes;

namespace Cash.IntegrationTests.TestHelpers;

/// <summary>
/// Carrega arquivos de contrato JSON compartilhados e valida compatibilidade retroativa na mesma versão da API.
/// </summary>
internal static class ContratoOpenApiHelper
{
    /// <summary>Lê um documento JSON localizado em <c>tests/contratos/</c>.</summary>
    internal static JsonNode Ler(string arquivo)
    {
        var caminho = Path.GetFullPath("../../../../../../tests/contratos/" + arquivo, AppContext.BaseDirectory);
        return JsonNode.Parse(File.ReadAllText(caminho))!;
    }

    /// <summary>
    /// Verifica se o contrato candidato preserva toda a estrutura da versão base, admitindo apenas propriedades opcionais novas.
    /// </summary>
    internal static bool Compativel(JsonNode? baseV1, JsonNode? candidata)
    {
        if (baseV1 is not JsonObject anterior)
        {
            return JsonNode.DeepEquals(baseV1, candidata);
        }

        if (candidata is not JsonObject atual)
        {
            return false;
        }

        if (atual.ContainsKey("required") && !anterior.ContainsKey("required"))
        {
            return false;
        }

        return anterior.All(par => atual.ContainsKey(par.Key) && Compativel(par.Value, atual[par.Key]));
    }
}
