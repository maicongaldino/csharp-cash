# Brain
Markdown, YAML, links relativos, índices curtos e fontes canônicas. Preserve IDs, estados reais e histórico ADR. Diferencie planejado, aprovado, implementado, integrado e homologado. Brainstorm não autoriza implementação. Atualize tarefas incrementalmente e valide links, IDs e dependências. Não inclua informações privadas, dados financeiros reais ou segredos.

Execute `node tools/brain/validate.mjs` e `node --test tests/git-rules.test.mjs tests/brain.test.mjs` antes de integrar. Use o front matter restrito documentado em padroes/documentacao.md e links Markdown inline relativos. Não use links de referência ou wikilinks como substituto de links verificáveis.
