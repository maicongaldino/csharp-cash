namespace Cash.Application;

/// <summary>Vincula a identidade validada à credencial de renovação do provedor.</summary>
public sealed record Credencial(Identidade Identidade, string Renovacao);
