// O build da aplicação copia exclusivamente estes dois recursos SQLite.
// Nenhum trecho da URL recebida é utilizado para montar um caminho de arquivo.
export function recursoSqliteSmoke(url) {
  switch (url) {
    case '/sqlite/vendor/index.mjs':
      return {
        caminho: 'node_modules/@sqlite.org/sqlite-wasm/dist/index.mjs',
        tipo: 'application/javascript',
      };
    case '/sqlite/vendor/sqlite3.wasm':
      return {
        caminho: 'node_modules/@sqlite.org/sqlite-wasm/dist/sqlite3.wasm',
        tipo: 'application/wasm',
      };
    default:
      return null;
  }
}
