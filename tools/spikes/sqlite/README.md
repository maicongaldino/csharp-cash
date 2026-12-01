# Spike CASH-0031

Ambiente descartável. Não executar no domínio da aplicação real.
Após npm ci, executar node tools/spikes/sqlite/preparar.mjs.
Servir tools/spikes/sqlite por HTTP em localhost, sem COOP/COEP, com MIME application/wasm para .wasm. Abrir index.html em perfil descartável do Chrome.
O protótipo compara 10 mil registros fictícios, cinco repetições de escrita em lote e leitura total ordenada, exportação .db, restauração, rollback SQLite e reabertura das conexões.
As medições incluem overhead dos respectivos mecanismos no mesmo worker; não representam a aplicação Angular inteira. A inicialização passou a ser medida separadamente a partir do segundo benchmark. Reabertura não equivale a reload real.
Versão experimental SQLite 3.54.1-build1 instalada isoladamente, sem alterar package.json ou lockfile principal. Dexie vem do lockfile existente.
Benchmark e nova navegação aprovados na execução 46582495316. Quota real, testes além do Chrome e Pages real não homologados. Não migrar banco com base neste incremento.
Fontes: https://sqlite.org/wasm/doc/trunk/persistence.md e https://github.com/sqlite/sqlite-wasm/releases.

Execução automatizada: node tools/spikes/sqlite/executar.mjs após preparar. Job sqlite-spike na PR da CASH-0031. Registra métricas brutas, tamanho bruto/gzip de assets e nova navegação para confirmar persistência. Novo incremento inclui service worker experimental, indisponibilidade do servidor, gravação/reload offline e segunda aba real; aprovado no CI 46582997343: offline com 10001 registros e bloqueio SQLite em segunda aba. Não é validação offline da PWA Angular nem matriz de navegadores.

Incremento seguinte: migração JSON simplificada, restauração integral e falha de quota injetada, estimativa de armazenamento. CI 46583339872 aprovado. Não simula preenchimento físico do disco.

Build experimental: node tools/spikes/sqlite/build-angular.mjs após preparar; gera dist/sqlite-spike com base /cash-spike/ e restaura angular.json. Executar runner em seguida. O smoke Angular usa os mesmos dados fictícios da origem de teste. Não publicar esse build. CI 46585418677 aprovado: Angular leu 10001 registros de cada banco; build experimental 131,00 kB inicial, assets externos à parte. Build oficial inalterado.

Após a retirada do Dexie da aplicação (CASH-0006), o preparador instala Dexie 4.2.1 apenas no diretório descartável vendor do spike. O benchmark permanece histórico e independente da aplicação e do CI normal.
