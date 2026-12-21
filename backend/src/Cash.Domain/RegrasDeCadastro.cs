namespace Cash.Domain;

/// <summary>Regras comuns a cartões, recorrências, planejamento e lançamentos.</summary>
public static class RegrasDeCadastro
{
  public static void Validar(Guid id, long versao)
  {
    if (id == Guid.Empty || versao is < 0 or long.MaxValue) throw new RegraInvalida();
  }

  public static void Nome(string nome, int maximo, bool opcional = false)
  {
    if (nome == null || (!opcional && string.IsNullOrWhiteSpace(nome)) ||
        nome.EnumerateRunes().Count() > maximo || nome.Any(char.IsControl) ||
        nome != nome.Trim() || nome.StartsWith('\uFEFF') || nome.EndsWith('\uFEFF'))
      throw new RegraInvalida();
  }

  public static void Categoria(string categoria)
  {
    if (categoria is not ("Alimentacao" or "Transporte" or "Lazer" or "Saude" or "Casa" or
      "Educacao" or "Streaming" or "Outros" or "Geral")) throw new RegraInvalida();
  }
}
