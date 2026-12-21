using System.Text.Json.Nodes;
using Xunit;

public class ContratoV1
{
  internal static JsonNode Ler(string arquivo) => JsonNode.Parse(File.ReadAllText(
    Path.GetFullPath("../../../../../../tests/contratos/" + arquivo, AppContext.BaseDirectory)))!;

  // Preserva estruturas existentes e admite propriedades opcionais novas.
  internal static bool Compativel(JsonNode? baseV1, JsonNode? candidata)
  {
    if (baseV1 is not JsonObject anterior) return JsonNode.DeepEquals(baseV1, candidata);
    if (candidata is not JsonObject atual) return false;
    if (atual.ContainsKey("required") && !anterior.ContainsKey("required")) return false;
    return anterior.All(par => atual.ContainsKey(par.Key) && Compativel(par.Value, atual[par.Key]));
  }

  [Fact]
  public void RejeitaQuebrasNaMesmaVersao()
  {
    var original = Ler("openapi-v1.json")["components"]!["schemas"]!["NovaTransacao"]!;
    var alterado = original.DeepClone();
    alterado["properties"]!["nova"] = new JsonObject { ["type"] = "string" };
    Assert.True(Compativel(original, alterado));
    alterado["required"]!.AsArray().Add("data");
    Assert.False(Compativel(original, alterado));
    alterado = original.DeepClone();
    alterado["properties"]!.AsObject().Remove("id");
    Assert.False(Compativel(original, alterado));
    alterado = original.DeepClone();
    var propriedades = alterado["properties"]!.AsObject();
    propriedades["reais"] = propriedades["centavos"]!.DeepClone();
    propriedades.Remove("centavos");
    Assert.False(Compativel(original, alterado));
  }
}
