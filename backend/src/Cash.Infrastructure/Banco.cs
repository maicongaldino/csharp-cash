using Microsoft.EntityFrameworkCore;

namespace Cash.Infrastructure;

/// <summary>
/// Contexto EF Core utilizado pelas migrations históricas e pelas consultas SQL projetadas no PostgreSQL.
/// </summary>
public sealed class Banco(DbContextOptions<Banco> options) : DbContext(options);
