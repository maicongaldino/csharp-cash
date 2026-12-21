namespace Cash.Domain;

public sealed record Cartao(bool Arquivado)
{
  public bool AceitaNovoVinculo => !Arquivado;
}
