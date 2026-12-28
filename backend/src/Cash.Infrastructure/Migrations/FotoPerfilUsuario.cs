using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261228000100_FotoPerfilUsuario")]
public sealed class FotoPerfilUsuario : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        ALTER TABLE privado.perfis
            ADD COLUMN foto_url text NULL CHECK (foto_url IS NULL OR (char_length(foto_url) BETWEEN 1 AND 45000 AND foto_url = btrim(foto_url) AND foto_url !~ '[[:cntrl:]]')),
            ADD COLUMN foto_editada_manualmente boolean NOT NULL DEFAULT false;
        """);
}
