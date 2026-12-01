# Testes locais

Após `npm ci` com Node 22.16.0:

- `npm run test:rules`: regras Git.
- `npm run test:unit`: compila e executa testes de datas e analytics; remove saída temporária.
- `npm run test:smoke`: requer Chrome instalado (defina CHROME_BIN se necessário); usa perfil e origem HTTP temporários, sem acesso ao banco real. Testa ServicoDexie, exportação/importação e rollback.

Execução no CI de baseline; CASH-0004 aprovada na execução 46577758935: 23 testes e smoke IndexedDB real, além de tipagem, lint e build. Não equivale a teste E2E de todas as telas.
