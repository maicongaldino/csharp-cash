using Cash.Domain;

namespace Cash.Application;

public static class FalhasFinanceiras
{
  public static bool RegraViolada(Exception erro) => erro is RegraInvalida;
}
