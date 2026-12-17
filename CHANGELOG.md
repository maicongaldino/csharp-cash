# Changelog

## v1.1.2 — 2026-12-17

### Novidades

- isolar Environment de homologação

### Manutenção e qualidade

- retirar flag de transição (#80)

### Documentação

- encerrar CASH-0093

## v1.1.1 — 2026-12-15

### Manutenção e qualidade

- implementar Gitflow simplificado

## v1.1.0 — 2026-12-14

- Objetivo financeiro nomeado, projeção de aportes e simulador de cenários separado do plano salvo.
- Dashboard com navegação unificada por ícones, gráficos de evolução, gastos, tendências e indicadores, com alternativas textuais e filtros.
- Comparação de períodos equivalentes, análise por categoria e calendário de intensidade das despesas; distinção entre valores registrados e planejados.
- Indicadores de comprometimento da renda, gastos fixos e avulsos, saldo registrado e aporte planejado. Insights locais com explicações e ações.
- Melhorias de responsividade, foco, contraste automatizado, temas, animações e organização dos estilos e componentes.
- Melhorias de qualidade e desempenho, incluindo cenários automatizados de grandes históricos.
- Atualização protegida do banco local para o schema 6, preservando os dados existentes e o formato de backup criptografado `.cashbackup`. Guarde uma cópia externa antes de atualizar. A v1.0.0 não abre bancos já migrados para o schema 6; em caso de defeito, preservar o banco atual e preferir uma correção compatível com v6, sem downgrade automático.

## v1.0.0 — 2026-12-11

- Persistência financeira local em SQLite WASM e OPFS, com migrations e valores em centavos inteiros.
- PWA instalável com funcionamento offline após o primeiro carregamento e atualização sem recarga forçada.
- Tema Obsidian Violet com modos claro e escuro, navegação responsiva e suporte a teclado.
- Arquivamento de cartões com preservação dos vínculos históricos. Gastos fixos mantêm condições históricas e distinguem competência da data de pagamento.
- Backups externos em `.cashbackup` com AES-256-GCM. A pasta é opcional e a automação mantém cinco cópias verificadas em condições normais. Downloads manuais e cópias de emergência ficam fora da rotação.
- Restauração de `.cashbackup` e de backups `.db` anteriores, inclusive pela tela inicial quando o banco está corrompido.
- Publicação de arquivos estáticos pela Cloudflare com verificação de integridade. A galeria do README é gerada a partir do mesmo candidato homologado, usando dados fictícios.
