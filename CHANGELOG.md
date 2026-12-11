# Changelog

## v1.0.0 — 2026-12-11

- Persistência financeira local em SQLite WASM e OPFS, com migrations e valores em centavos inteiros.
- PWA instalável com funcionamento offline após o primeiro carregamento e atualização sem recarga forçada.
- Tema Obsidian Violet com modos claro e escuro, navegação responsiva e suporte a teclado.
- Arquivamento de cartões com preservação dos vínculos históricos. Gastos fixos mantêm condições históricas e distinguem competência da data de pagamento.
- Backups externos em `.cashbackup` com AES-256-GCM. A pasta é opcional e a automação mantém cinco cópias verificadas em condições normais. Downloads manuais e cópias de emergência ficam fora da rotação.
- Restauração de `.cashbackup` e de backups `.db` anteriores, inclusive pela tela inicial quando o banco está corrompido.
- Publicação de arquivos estáticos pela Cloudflare com verificação de integridade. A galeria do README é gerada a partir do mesmo candidato homologado, usando dados fictícios.
