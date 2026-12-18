using Mono.Cecil;
using System.Xml.Linq;
using Xunit;

public class LimitesTests
{
  private static readonly Dictionary<string, string[]> Matriz = new()
  {
    ["Cash.Domain"] = [],
    ["Cash.Application"] = ["Cash.Domain"],
    ["Cash.Infrastructure"] = ["Cash.Application", "Cash.Domain"],
    ["Cash.Api"] = ["Cash.Application", "Cash.Infrastructure"]
  };

  private static string? Violacao(string projeto, string tipo, string dependencia)
  {
    if (projeto is "Cash.Domain" or "Cash.Application" &&
      !(dependencia.StartsWith("System.") || dependencia.StartsWith("Microsoft.CSharp.") ||
        dependencia.StartsWith(projeto + ".") || dependencia.StartsWith("Cash.Domain.")))
      return "núcleo";
    if (projeto == "Cash.Api" && !tipo.StartsWith("Program/") && tipo != "Program")
    {
      if (dependencia.StartsWith("Microsoft.EntityFrameworkCore.")) return "persistência";
      if (dependencia.StartsWith("Cash.Infrastructure.") || dependencia.StartsWith("Npgsql.")) return "composição";
    }
    if (dependencia.StartsWith("Cash.") && !dependencia.StartsWith(projeto + ".") &&
      !Matriz[projeto].Any(p => dependencia.StartsWith(p + "."))) return "referência inversa";
    var origem = tipo.Split('.');
    var destino = dependencia.Split('.');
    if (projeto == "Cash.Application" && origem.Length > 3 && destino.Length > 3 &&
       dependencia.StartsWith(projeto + ".") && origem[2] != destino[2] && destino[2] != "Contratos")
      return "lateral";
    return null;
  }

  [Theory]
  [InlineData("Cash.Domain", "Cash.Domain.Valor", "Npgsql.NpgsqlConnection", "núcleo")]
  [InlineData("Cash.Infrastructure", "Cash.Infrastructure.Banco", "Cash.Api.Entrada", "referência inversa")]
  [InlineData("Cash.Api", "Cash.Api.Endpoints.Cartoes", "Cash.Infrastructure.Banco", "composição")]
  [InlineData("Cash.Api", "Cash.Api.Endpoints.Cartoes", "Microsoft.EntityFrameworkCore.DbContext", "persistência")]
  [InlineData("Cash.Application", "Cash.Application.Cartoes.Salvar", "Cash.Application.Fixos.Interno", "lateral")]
  public void DetectaFronteira(string projeto, string tipo, string dependencia, string motivo) =>
    Assert.Equal(motivo, Violacao(projeto, tipo, dependencia));

  [Fact]
  public void ReferenciasEUsosCompilados()
  {
    var raiz = Path.GetFullPath("../../../../../src", AppContext.BaseDirectory);
    Assert.Equal(Matriz.Keys.Order(), Directory.GetFiles(raiz, "*.csproj", SearchOption.AllDirectories)
      .Select(Path.GetFileNameWithoutExtension).Order());
    foreach (var (projeto, permitidos) in Matriz)
    {
      var xml = XDocument.Load(Path.Combine(raiz, projeto, projeto + ".csproj"));
      Assert.Equal(permitidos.Order(), xml.Descendants("ProjectReference")
        .Select(x => Path.GetFileNameWithoutExtension(x.Attribute("Include")!.Value)).Order());
      if (projeto is "Cash.Domain" or "Cash.Application") Assert.Empty(xml.Descendants("PackageReference"));
      using var modulo = ModuleDefinition.ReadModule(Path.Combine(AppContext.BaseDirectory, projeto + ".dll"));
      Assert.Equal(projeto == "Cash.Api", modulo.EntryPoint != null);
      foreach (var tipo in modulo.GetTypes().Where(t => t.Name != "<Module>"))
      {
        var tipos = tipo.Fields.Select(f => f.FieldType)
          .Concat(tipo.Interfaces.Select(i => i.InterfaceType))
          .Concat(tipo.Methods.SelectMany(m => m.Parameters.Select(p => p.ParameterType).Append(m.ReturnType)))
          .Concat(tipo.Methods.Where(m => m.HasBody).SelectMany(m => m.Body.Variables.Select(v => v.VariableType)
            .Concat(m.Body.Instructions.Select(i => i.Operand).OfType<MemberReference>()
              .Select(r => r as TypeReference ?? r.DeclaringType))));
        if (tipo.BaseType != null) tipos = tipos.Append(tipo.BaseType);
        foreach (var alvo in tipos.SelectMany(Expandir).Where(t => !t.IsGenericParameter && t.Namespace.Length > 0))
        {
          var erro = Violacao(projeto, tipo.FullName, alvo.FullName);
          Assert.True(erro == null, $"{erro}: {tipo.FullName} -> {alvo.FullName}");
        }
      }
    }
  }

  private static IEnumerable<TypeReference> Expandir(TypeReference tipo)
  {
    yield return tipo.GetElementType();
    if (tipo is GenericInstanceType generico)
      foreach (var argumento in generico.GenericArguments.SelectMany(Expandir)) yield return argumento;
  }
}
