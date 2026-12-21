using System.Xml.Linq;
using Mono.Cecil;
using Xunit;

namespace Cash.ArchitectureTests;

/// <summary>
/// Verifica referências entre projetos, ausência de pacotes externos no núcleo e limites de dependência no IL compilado conforme ADR-0006.
/// </summary>
public sealed class LimitesTests
{
    private static readonly Dictionary<string, string[]> MatrizDeDependencias = new() {
        ["Cash.Domain"] = [],
        ["Cash.Application"] = ["Cash.Domain"],
        ["Cash.Infrastructure"] = ["Cash.Application", "Cash.Domain"],
        ["Cash.Api"] = ["Cash.Application", "Cash.Infrastructure"]
    };

    [Theory]
    [InlineData("Cash.Domain", "Cash.Domain.Valor", "Npgsql.NpgsqlConnection", "núcleo")]
    [InlineData("Cash.Infrastructure", "Cash.Infrastructure.Banco", "Cash.Api.Entrada", "referência inversa")]
    [InlineData("Cash.Api", "Cash.Api.Endpoints.Cartoes", "Cash.Infrastructure.Banco", "composição")]
    [InlineData("Cash.Api", "Cash.Api.Endpoints.Cartoes", "Microsoft.EntityFrameworkCore.DbContext", "persistência")]
    [InlineData("Cash.Application", "Cash.Application.Cartoes.Salvar", "Cash.Application.Fixos.Interno", "lateral")]
    [InlineData("Cash.Application", "Cash.Application.Cartoes.Salvar", "Cash.Application.Contratos.Operacoes.Recibo", null)]
    [InlineData("Cash.Application", "Cash.Application.Contratos.Operacoes.Recibo", "Cash.Application.Cartoes.Salvar", "lateral")]
    public void AvaliarViolacao_QuandoDependenciaProibida_DeveClassificarFronteira(
        string projeto,
        string tipo,
        string dependencia,
        string? motivoEsperado)
    {
        var motivo = AvaliarViolacao(projeto, tipo, dependencia);

        Assert.Equal(motivoEsperado, motivo);
    }

    [Fact]
    public void ProjetosDeProducao_DevemRespeitarReferenciasEEntryPointDaArquitetura()
    {
        var raizProducao = Path.GetFullPath("../../../../../src", AppContext.BaseDirectory);
        var projetosEncontrados = Directory
            .GetFiles(raizProducao, "*.csproj", SearchOption.AllDirectories)
            .Select(Path.GetFileNameWithoutExtension)
            .Order();

        Assert.Equal(MatrizDeDependencias.Keys.Order(), projetosEncontrados);

        foreach (var (projeto, permitidos) in MatrizDeDependencias)
        {
            var documento = XDocument.Load(Path.Combine(raizProducao, projeto, projeto + ".csproj"));
            var referenciasDeProjeto = documento
                .Descendants("ProjectReference")
                .Select(elemento => Path.GetFileNameWithoutExtension(elemento.Attribute("Include")!.Value))
                .Order();

            Assert.Equal(permitidos.Order(), referenciasDeProjeto);

            if (projeto is "Cash.Domain" or "Cash.Application")
            {
                Assert.Empty(documento.Descendants("PackageReference"));
            }

            using var modulo = ModuleDefinition.ReadModule(Path.Combine(AppContext.BaseDirectory, projeto + ".dll"));
            Assert.Equal(projeto == "Cash.Api", modulo.EntryPoint is not null);
        }
    }

    [Fact]
    public void AssembliesCompilados_NaoDevemViolarLimitesEntreCamadasEFeatures()
    {
        foreach (var projeto in MatrizDeDependencias.Keys)
        {
            using var modulo = ModuleDefinition.ReadModule(Path.Combine(AppContext.BaseDirectory, projeto + ".dll"));

            foreach (var tipo in modulo.GetTypes().Where(definicao => definicao.Name != "<Module>"))
            {
                var referencias = ObterTiposReferenciados(tipo)
                    .SelectMany(ExpandirTipo)
                    .Where(alvo => !alvo.IsGenericParameter && alvo.Namespace.Length > 0);

                foreach (var alvo in referencias)
                {
                    var erro = AvaliarViolacao(projeto, tipo.FullName, alvo.FullName);
                    Assert.True(erro is null, $"{erro}: {tipo.FullName} -> {alvo.FullName}");
                }
            }
        }
    }

    [Fact]
    public void InspecaoDeIl_DeveDetectarInfraestruturaEmArgumentoDeMetodoGenerico()
    {
        using var modulo = ModuleDefinition.ReadModule(typeof(LimitesTests).Assembly.Location);
        var tipoAtual = modulo.GetType(typeof(LimitesTests).FullName!);
        var metodo = tipoAtual.Methods.Single(definicao => definicao.Name == nameof(UsoIndiretoParaTeste));

        var tipos = metodo.Body.Instructions
            .Select(instrucao => instrucao.Operand)
            .OfType<MemberReference>()
            .SelectMany(TiposDoOperando)
            .SelectMany(ExpandirTipo);

        Assert.Contains(
            tipos,
            alvo => AvaliarViolacao("Cash.Domain", "Cash.Domain.Valor", alvo.FullName) == "núcleo"
                && alvo.FullName == "Npgsql.NpgsqlConnection");
    }

    private static string? AvaliarViolacao(string projeto, string tipo, string dependencia)
    {
        if (projeto is "Cash.Domain" or "Cash.Application" && !EhDependenciaPermitidaNoNucleo(projeto, dependencia))
        {
            return "núcleo";
        }

        if (projeto == "Cash.Api" && !EhRaizDeComposicao(tipo))
        {
            if (dependencia.StartsWith("Microsoft.EntityFrameworkCore.", StringComparison.Ordinal))
            {
                return "persistência";
            }

            if (dependencia.StartsWith("Cash.Infrastructure.", StringComparison.Ordinal)
                || dependencia.StartsWith("Npgsql.", StringComparison.Ordinal))
            {
                return "composição";
            }
        }

        if (dependencia.StartsWith("Cash.", StringComparison.Ordinal)
            && !dependencia.StartsWith(projeto + ".", StringComparison.Ordinal)
            && !MatrizDeDependencias[projeto].Any(permitido => dependencia.StartsWith(permitido + ".", StringComparison.Ordinal)))
        {
            return "referência inversa";
        }

        if (EhReferenciaLateralNaAplicacao(projeto, tipo, dependencia))
        {
            return "lateral";
        }

        return null;
    }

    private static bool EhDependenciaPermitidaNoNucleo(string projeto, string dependencia) =>
        dependencia.StartsWith("System.", StringComparison.Ordinal)
        || dependencia.StartsWith("Microsoft.CSharp.", StringComparison.Ordinal)
        || dependencia.StartsWith(projeto + ".", StringComparison.Ordinal)
        || dependencia.StartsWith("Cash.Domain.", StringComparison.Ordinal);

    private static bool EhRaizDeComposicao(string tipo) =>
        tipo == "Program" || tipo.StartsWith("Program/", StringComparison.Ordinal);

    private static bool EhReferenciaLateralNaAplicacao(string projeto, string tipo, string dependencia)
    {
        if (projeto != "Cash.Application" || !dependencia.StartsWith(projeto + ".", StringComparison.Ordinal))
        {
            return false;
        }

        var origem = tipo.Split('.');
        var destino = dependencia.Split('.');

        return origem.Length > 3
            && destino.Length > 3
            && origem[2] != destino[2]
            && destino[2] != "Contratos";
    }

    private static IEnumerable<TypeReference> ObterTiposReferenciados(TypeDefinition tipo)
    {
        var referencias = tipo.Fields.Select(campo => campo.FieldType)
            .Concat(tipo.Interfaces.Select(implementacao => implementacao.InterfaceType))
            .Concat(tipo.Methods.SelectMany(metodo =>
                metodo.Parameters.Select(parametro => parametro.ParameterType).Append(metodo.ReturnType)))
            .Concat(tipo.Methods
                .Where(metodo => metodo.HasBody)
                .SelectMany(metodo =>
                    metodo.Body.Variables.Select(variavel => variavel.VariableType)
                        .Concat(metodo.Body.Instructions
                            .Select(instrucao => instrucao.Operand)
                            .OfType<MemberReference>()
                            .SelectMany(TiposDoOperando))));

        return tipo.BaseType is not null
            ? referencias.Append(tipo.BaseType)
            : referencias;
    }

    private static IEnumerable<TypeReference> TiposDoOperando(MemberReference membro)
    {
        yield return membro as TypeReference ?? membro.DeclaringType;

        if (membro is GenericInstanceMethod metodoGenerico)
        {
            foreach (var argumento in metodoGenerico.GenericArguments)
            {
                yield return argumento;
            }
        }
    }

    private static IEnumerable<TypeReference> ExpandirTipo(TypeReference tipo)
    {
        if (tipo is TypeSpecification especificacao)
        {
            foreach (var elemento in ExpandirTipo(especificacao.ElementType))
            {
                yield return elemento;
            }
        }
        else
        {
            yield return tipo;
        }

        if (tipo is GenericInstanceType tipoGenerico)
        {
            foreach (var argumento in tipoGenerico.GenericArguments.SelectMany(ExpandirTipo))
            {
                yield return argumento;
            }
        }
    }

    private static void UsoIndiretoParaTeste() =>
        GC.KeepAlive(Array.Empty<List<Npgsql.NpgsqlConnection>>());
}
