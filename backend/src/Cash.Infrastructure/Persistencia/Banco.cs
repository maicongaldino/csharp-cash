using Microsoft.EntityFrameworkCore;

namespace Cash.Infrastructure;

/// <summary>Contexto EF das migrations e das consultas PostgreSQL.</summary>
public sealed class Banco(DbContextOptions<Banco> options) : DbContext(options);
